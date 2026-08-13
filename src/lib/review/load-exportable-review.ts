import "server-only";

import { logAuthorizationCheck } from "@/lib/auth/authorization-log";
import {
  assertRequestAuthenticated,
  getRequestAuth,
} from "@/lib/auth/request-auth";
import {
  AuthSessionError,
  UnauthenticatedError,
} from "@/lib/auth/require-authenticated-user";
import { formatDateTimeStable } from "@/lib/history/format";
import {
  mapHumanReviewEventRow,
  type HumanReviewEventRecord,
  type HumanReviewEventRow,
} from "@/lib/review/human-review-events";
import { logReviewExportLoad } from "@/lib/review/review-export-load-log";
import {
  REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
  REVIEW_EXPORT_NOT_READY_MESSAGE,
  REVIEW_EXPORT_QUERY_NAMES,
  REVIEW_EXPORT_RESULT_INCOMPLETE_MESSAGE,
} from "@/lib/review/review-export-query-names";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import {
  mapHumanReviewFields,
  type HumanReviewInfo,
} from "@/types/human-review";
import type { ReviewResultPayloadRow, ReviewTaskRow } from "@/types/database";
import type {
  PolicyReviewPayload,
  PolicyReviewSource,
} from "@/types/policy-review";

export type ReviewExportErrorCode =
  | "REVIEW_EXPORT_UNAUTHENTICATED"
  | "REVIEW_EXPORT_NOT_FOUND"
  | "REVIEW_EXPORT_NOT_READY"
  | "REVIEW_EXPORT_RESULT_INCOMPLETE"
  | "REVIEW_EXPORT_DATA_UNAVAILABLE"
  | "REVIEW_EXPORT_PERMISSION_DENIED"
  | "REVIEW_EXPORT_INVALID";

export class ReviewExportError extends Error {
  readonly code: ReviewExportErrorCode;
  readonly status: number;

  constructor(code: ReviewExportErrorCode, message: string, status: number) {
    super(message);
    this.name = "ReviewExportError";
    this.code = code;
    this.status = status;
  }
}

export type ExportableReviewReport = {
  taskId: string;
  taskCode: string;
  policyName: string;
  issuingAuthority: string;
  reviewedAt: string;
  answer: PolicyReviewPayload;
  sources: PolicyReviewSource[];
  humanReview: HumanReviewInfo;
  humanReviewEvents: HumanReviewEventRecord[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePayload(value: unknown): PolicyReviewPayload | null {
  if (!isRecord(value)) return null;
  if (typeof value.summary !== "string") return null;
  if (!Array.isArray(value.riskItems)) return null;
  if (typeof value.overallRisk !== "string") return null;
  return value as unknown as PolicyReviewPayload;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : null;
}

function parseSource(value: unknown): PolicyReviewSource | null {
  if (!isRecord(value)) return null;
  const sourceId = asNullableString(value.sourceId);
  const documentTitle = asNullableString(value.documentTitle);
  const content = asNullableString(value.content);
  if (!sourceId || !documentTitle || !content) return null;

  const rank =
    typeof value.rank === "number" && Number.isFinite(value.rank)
      ? value.rank
      : 0;
  const similarity =
    typeof value.similarity === "number" && Number.isFinite(value.similarity)
      ? value.similarity
      : 0;

  return {
    sourceId,
    rank,
    chunkId: asNullableString(value.chunkId) ?? "",
    documentId: asNullableString(value.documentId) ?? "",
    documentTitle,
    documentType: asNullableString(value.documentType),
    issuingAuthority: asNullableString(value.issuingAuthority),
    validityStatus: asNullableString(value.validityStatus),
    sectionPath: asNullableString(value.sectionPath),
    articleNumber: asNullableString(value.articleNumber),
    paragraphNumber: asNullableString(value.paragraphNumber),
    content,
    similarity,
    sourceUrl: asNullableString(value.sourceUrl),
    truncated: value.truncated === true,
  };
}

function parseSources(value: unknown): PolicyReviewSource[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(parseSource)
    .filter((item): item is PolicyReviewSource => item !== null)
    .sort((a, b) => a.rank - b.rank);
}

function parseHumanReviewEvents(data: unknown): HumanReviewEventRecord[] {
  if (!Array.isArray(data)) {
    return [];
  }

  const events: HumanReviewEventRecord[] = [];
  for (const row of data as HumanReviewEventRow[]) {
    const mapped = mapHumanReviewEventRow(row);
    if (mapped) {
      events.push(mapped);
    }
  }
  return events;
}

function logExportLoad(input: {
  status: Parameters<typeof logReviewExportLoad>[0]["status"];
  startedAt: number;
  errorCode?: string;
}): void {
  logReviewExportLoad({
    status: input.status,
    durationMs: Math.round(performance.now() - input.startedAt),
    errorCode: input.errorCode,
  });
}

function throwDataUnavailable(): never {
  throw new ReviewExportError(
    "REVIEW_EXPORT_DATA_UNAVAILABLE",
    REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
    503,
  );
}

/**
 * 加载当前用户可导出的已完成审查报告。
 * 仅返回结构化审查结果与安全来源元数据，不含 prompt / 原文哈希以外的敏感内部字段。
 */
export async function loadExportableReviewReport(
  taskId: string,
): Promise<ExportableReviewReport> {
  const startedAt = performance.now();

  if (
    !taskId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      taskId,
    )
  ) {
    logExportLoad({ status: "not-found", startedAt });
    throw new ReviewExportError(
      "REVIEW_EXPORT_NOT_FOUND",
      "审查任务不存在或无权访问",
      404,
    );
  }

  let supabase;
  let userId: string;
  try {
    const auth = await getRequestAuth();
    const resolved = assertRequestAuthenticated(auth);
    supabase = resolved.supabase;
    userId = resolved.user.id;
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logExportLoad({
        status: "unauthenticated",
        startedAt,
        errorCode: "UNAUTHENTICATED",
      });
      throw new ReviewExportError(
        "REVIEW_EXPORT_UNAUTHENTICATED",
        "请先登录后再导出审查报告",
        401,
      );
    }
    if (error instanceof AuthSessionError) {
      logExportLoad({
        status: "data-unavailable",
        startedAt,
        errorCode: "AUTH_SESSION_ERROR",
      });
      throw new ReviewExportError(
        "REVIEW_EXPORT_DATA_UNAVAILABLE",
        REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
        503,
      );
    }
    throw error;
  }

  let taskQuery;
  try {
    taskQuery = await executeReadOnlySupabaseQuery({
      queryName: REVIEW_EXPORT_QUERY_NAMES.TASK,
      query: (signal) =>
        supabase
          .from("review_tasks")
          .select(
            "id, user_id, task_code, policy_name, issuing_authority, status, completed_at, created_at",
          )
          .eq("id", taskId)
          .retry(false)
          .abortSignal(signal)
          .maybeSingle(),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logExportLoad({
        status: "data-unavailable",
        startedAt,
        errorCode: "READ_ONLY_QUERY_UNAVAILABLE",
      });
      throwDataUnavailable();
    }
    throw error;
  }

  if (taskQuery.error) {
    logExportLoad({
      status: "data-unavailable",
      startedAt,
      errorCode: taskQuery.error.code ?? "TASK_QUERY_ERROR",
    });
    throwDataUnavailable();
  }

  if (!taskQuery.data) {
    logAuthorizationCheck({ resource: "review", allowed: false });
    logExportLoad({ status: "not-found", startedAt });
    throw new ReviewExportError(
      "REVIEW_EXPORT_NOT_FOUND",
      "审查任务不存在或无权访问",
      404,
    );
  }

  const task = taskQuery.data as ReviewTaskRow & { user_id: string };

  if (task.user_id !== userId) {
    logAuthorizationCheck({ resource: "review", allowed: false });
    logExportLoad({ status: "not-found", startedAt });
    throw new ReviewExportError(
      "REVIEW_EXPORT_NOT_FOUND",
      "审查任务不存在或无权访问",
      404,
    );
  }

  logAuthorizationCheck({ resource: "review", allowed: true });

  if (task.status === "draft" || task.status === "processing") {
    logExportLoad({ status: "not-ready", startedAt });
    throw new ReviewExportError(
      "REVIEW_EXPORT_NOT_READY",
      REVIEW_EXPORT_NOT_READY_MESSAGE,
      409,
    );
  }

  if (task.status !== "completed") {
    logExportLoad({ status: "not-ready", startedAt });
    throw new ReviewExportError(
      "REVIEW_EXPORT_NOT_READY",
      REVIEW_EXPORT_NOT_READY_MESSAGE,
      409,
    );
  }

  let payloadQuery;
  let eventsQuery;
  try {
    [payloadQuery, eventsQuery] = await Promise.all([
      executeReadOnlySupabaseQuery({
        queryName: REVIEW_EXPORT_QUERY_NAMES.PAYLOAD,
        query: (signal) =>
          supabase
            .from("review_result_payloads")
            .select(
              "task_id, result_json, citations_json, generated_at, human_review_status, human_review_note, reviewed_at",
            )
            .eq("task_id", taskId)
            .retry(false)
            .abortSignal(signal)
            .maybeSingle(),
      }),
      executeReadOnlySupabaseQuery({
        queryName: REVIEW_EXPORT_QUERY_NAMES.HUMAN_REVIEW_EVENTS,
        query: (signal) =>
          supabase
            .from("human_review_events")
            .select(
              "id, review_task_id, previous_status, new_status, comment, created_at",
            )
            .eq("review_task_id", taskId)
            .order("created_at", { ascending: false })
            .retry(false)
            .abortSignal(signal),
      }),
    ]);
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logExportLoad({
        status: "data-unavailable",
        startedAt,
        errorCode: "READ_ONLY_QUERY_UNAVAILABLE",
      });
      throwDataUnavailable();
    }
    throw error;
  }

  if (payloadQuery.error) {
    logExportLoad({
      status: "data-unavailable",
      startedAt,
      errorCode: payloadQuery.error.code ?? "PAYLOAD_QUERY_ERROR",
    });
    throwDataUnavailable();
  }

  if (eventsQuery.error) {
    logExportLoad({
      status: "data-unavailable",
      startedAt,
      errorCode: eventsQuery.error.code ?? "EVENTS_QUERY_ERROR",
    });
    throwDataUnavailable();
  }

  if (!payloadQuery.data) {
    logExportLoad({ status: "incomplete", startedAt });
    throw new ReviewExportError(
      "REVIEW_EXPORT_RESULT_INCOMPLETE",
      REVIEW_EXPORT_RESULT_INCOMPLETE_MESSAGE,
      409,
    );
  }

  const payloadRow = payloadQuery.data as Pick<
    ReviewResultPayloadRow,
    | "result_json"
    | "citations_json"
    | "generated_at"
    | "human_review_status"
    | "human_review_note"
    | "reviewed_at"
  >;

  const answer = parsePayload(payloadRow.result_json);
  if (!answer) {
    logExportLoad({ status: "incomplete", startedAt });
    throw new ReviewExportError(
      "REVIEW_EXPORT_RESULT_INCOMPLETE",
      REVIEW_EXPORT_RESULT_INCOMPLETE_MESSAGE,
      409,
    );
  }

  const sources = parseSources(payloadRow.citations_json);
  const reviewedAt = formatDateTimeStable(
    payloadRow.generated_at || task.completed_at || task.created_at,
  );
  const humanReview = mapHumanReviewFields(payloadRow);
  const humanReviewEvents = parseHumanReviewEvents(eventsQuery.data);

  logExportLoad({ status: "ok", startedAt });

  return {
    taskId: task.id,
    taskCode: task.task_code,
    policyName: task.policy_name,
    issuingAuthority: task.issuing_authority?.trim() || "未填写",
    reviewedAt,
    answer,
    sources,
    humanReview: {
      ...humanReview,
      reviewedAt: humanReview.reviewedAt
        ? formatDateTimeStable(humanReview.reviewedAt)
        : null,
    },
    humanReviewEvents,
  };
}

export function buildReviewExportFilename(
  policyName: string,
  extension: "docx" | "pdf",
): string {
  const stem = policyName
    .trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  const safeStem = stem.length > 0 ? stem : "政策审查";
  return `${safeStem}-公平竞争初步审查报告.${extension}`;
}
