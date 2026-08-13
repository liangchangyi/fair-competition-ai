import "server-only";

import { logAuthorizationCheck } from "@/lib/auth/authorization-log";
import {
  AuthSessionError,
  UnauthenticatedError,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import type { createClient } from "@/lib/supabase/server";
import {
  normalizeHumanReviewComment,
  HUMAN_REVIEW_COMMENT_MAX_LENGTH,
} from "@/lib/review/normalize-human-review-comment";
import {
  createDefaultHumanReview,
  HUMAN_REVIEW_CONFLICT_MESSAGE,
  isHumanReviewStatus,
  mapHumanReviewFields,
  type HumanReviewErrorCode,
  type HumanReviewInfo,
  type HumanReviewStatus,
} from "@/types/human-review";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export class HumanReviewServiceError extends Error {
  readonly code: HumanReviewErrorCode;
  readonly status: number;

  constructor(code: HumanReviewErrorCode, message: string, status: number) {
    super(message);
    this.name = "HumanReviewServiceError";
    this.code = code;
    this.status = status;
  }
}

type RpcHumanReviewRow = {
  task_id: string;
  human_review_status: string;
  human_review_note: string | null;
  reviewed_at: string | null;
  updated_at: string;
};

type RpcErrorLike = {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
};

function firstRpcRow(data: unknown): RpcHumanReviewRow | null {
  if (Array.isArray(data) && data.length > 0) {
    return data[0] as RpcHumanReviewRow;
  }
  if (data && typeof data === "object" && "human_review_status" in data) {
    return data as RpcHumanReviewRow;
  }
  return null;
}

function logHumanReviewUpdate(input: {
  status: "success" | "conflict" | "forbidden" | "failed";
  previousStatus?: string | null;
  newStatus?: string | null;
  hasComment?: boolean;
  commentLength?: number;
}): void {
  const parts = [
    "operation=human-review-update",
    `status=${input.status}`,
  ];
  if (input.previousStatus !== undefined) {
    parts.push(`previousStatus=${input.previousStatus ?? "null"}`);
  }
  if (input.newStatus !== undefined) {
    parts.push(`newStatus=${input.newStatus ?? "null"}`);
  }
  if (input.hasComment !== undefined) {
    parts.push(`hasComment=${input.hasComment}`);
  }
  if (input.commentLength !== undefined) {
    parts.push(`commentLength=${input.commentLength}`);
  }

  if (input.status === "success") {
    if (process.env.NODE_ENV === "development") {
      console.debug(parts.join(" "));
    }
    return;
  }

  console.warn(parts.join(" "));
}

function logHumanReviewDiagnostic(input: {
  databaseCode: string;
  rpcFound: boolean;
  resultFound: boolean | null;
  mappedCode: HumanReviewErrorCode;
}): void {
  console.warn(
    [
      "operation=human-review-update",
      "status=failed",
      `databaseCode=${input.databaseCode || "unknown"}`,
      `rpcFound=${input.rpcFound}`,
      `resultFound=${input.resultFound === null ? "unknown" : input.resultFound}`,
      `mappedCode=${input.mappedCode}`,
    ].join(" "),
  );
}

function isDatabaseNotReadyError(error: RpcErrorLike): boolean {
  const code = error.code ?? "";
  const text = [
    error.message ?? "",
    error.details ?? "",
    error.hint ?? "",
  ]
    .join(" ")
    .toLowerCase();

  return (
    code === "PGRST202" ||
    code === "PGRST203" ||
    code === "PGRST204" ||
    code === "42883" ||
    code === "42703" ||
    text.includes("could not find the function") ||
    text.includes("schema cache") ||
    text.includes("does not exist") ||
    (text.includes("column") && text.includes("human_review"))
  );
}

function mapRpcError(
  error: RpcErrorLike,
  context: { resultFound: boolean | null },
): HumanReviewServiceError {
  const message = (error.message ?? "").toLowerCase();
  const details = (error.details ?? "").toLowerCase();
  const combined = `${message} ${details}`;
  const code = error.code ?? "";

  let mapped: HumanReviewServiceError;

  if (
    combined.includes("not authenticated") ||
    (code === "42501" && combined.includes("authenticated"))
  ) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_UNAUTHENTICATED",
      "当前没有有效登录会话",
      401,
    );
  } else if (isDatabaseNotReadyError(error)) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_DATABASE_NOT_READY",
      "人工复核数据库功能尚未初始化，请先执行对应数据库迁移。",
      503,
    );
  } else if (
    code === "42501" ||
    combined.includes("permission denied") ||
    combined.includes("permission")
  ) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_PERMISSION_DENIED",
      "无权修改该审查结果的复核状态",
      403,
    );
  } else if (combined.includes("task not completed")) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_TASK_NOT_COMPLETED",
      "仅已完成的审查任务可以保存人工复核",
      409,
    );
  } else if (combined.includes("result not found")) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_RESULT_NOT_FOUND",
      "该审查任务尚无可复核的审查结果。",
      404,
    );
  } else if (combined.includes("task not found") || code === "P0002") {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_NOT_FOUND",
      "审查任务不存在或无权访问",
      404,
    );
  } else if (combined.includes("human review conflict")) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_CONFLICT",
      HUMAN_REVIEW_CONFLICT_MESSAGE,
      409,
    );
  } else if (combined.includes("invalid human review status")) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_INVALID_STATUS",
      "人工复核状态无效",
      400,
    );
  } else if (combined.includes("note too long")) {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_COMMENT_TOO_LONG",
      "复核意见不能超过2000字符",
      400,
    );
  } else {
    mapped = new HumanReviewServiceError(
      "HUMAN_REVIEW_UPDATE_FAILED",
      "人工复核保存失败，请稍后重试",
      502,
    );
  }

  logHumanReviewDiagnostic({
    databaseCode: code,
    rpcFound: !isDatabaseNotReadyError(error),
    resultFound: context.resultFound,
    mappedCode: mapped.code,
  });

  return mapped;
}

/**
 * 更新人工复核状态与意见。不修改 AI 结构化结果。
 * 数据挂在 review_result_payloads（一任务一条），非 review_results 条款表。
 */
export async function updateReviewHumanStatus(input: {
  supabase: SupabaseServerClient;
  taskId: string;
  status: HumanReviewStatus;
  note: string;
  expectedPreviousStatus: HumanReviewStatus;
}): Promise<HumanReviewInfo> {
  if (!isHumanReviewStatus(input.status)) {
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_INVALID_STATUS",
      "人工复核状态无效",
      400,
    );
  }

  if (!isHumanReviewStatus(input.expectedPreviousStatus)) {
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_INVALID_STATUS",
      "人工复核状态无效",
      400,
    );
  }

  const note = normalizeHumanReviewComment(input.note);
  if (note.length > HUMAN_REVIEW_COMMENT_MAX_LENGTH) {
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_COMMENT_TOO_LONG",
      "复核意见不能超过2000字符",
      400,
    );
  }

  const {
    data: { user },
    error: userError,
  } = await input.supabase.auth.getUser();

  if (userError || !user) {
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_UNAUTHENTICATED",
      "当前没有有效登录会话",
      401,
    );
  }

  const { data: taskRow, error: taskError } = await input.supabase
    .from("review_tasks")
    .select("id, user_id, status")
    .eq("id", input.taskId)
    .maybeSingle();

  if (taskError) {
    if (isDatabaseNotReadyError(taskError)) {
      throw mapRpcError(taskError, { resultFound: null });
    }
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_NOT_FOUND",
      "审查任务不存在或无权访问",
      404,
    );
  }

  if (!taskRow) {
    logAuthorizationCheck({ resource: "review", allowed: false });
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_NOT_FOUND",
      "审查任务不存在或无权访问",
      404,
    );
  }

  if (taskRow.user_id !== user.id) {
    logAuthorizationCheck({ resource: "review", allowed: false });
    logHumanReviewUpdate({
      status: "forbidden",
      previousStatus: input.expectedPreviousStatus,
      newStatus: input.status,
    });
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_PERMISSION_DENIED",
      "无权修改该审查结果的复核状态",
      403,
    );
  }

  logAuthorizationCheck({ resource: "review", allowed: true });

  if (taskRow.status !== "completed") {
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_TASK_NOT_COMPLETED",
      "仅已完成的审查任务可以保存人工复核",
      409,
    );
  }

  // 一任务一条：review_result_payloads；不使用可能多行的 review_results 条款表。
  const { data: payloadRow, error: payloadError } = await input.supabase
    .from("review_result_payloads")
    .select("task_id")
    .eq("task_id", input.taskId)
    .maybeSingle();

  if (payloadError) {
    if (isDatabaseNotReadyError(payloadError)) {
      throw mapRpcError(payloadError, { resultFound: null });
    }
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_UPDATE_FAILED",
      "人工复核保存失败，请稍后重试",
      502,
    );
  }

  if (!payloadRow) {
    logHumanReviewDiagnostic({
      databaseCode: "none",
      rpcFound: true,
      resultFound: false,
      mappedCode: "HUMAN_REVIEW_RESULT_NOT_FOUND",
    });
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_RESULT_NOT_FOUND",
      "该审查任务尚无可复核的审查结果。",
      404,
    );
  }

  const { data, error } = await input.supabase.rpc(
    "update_review_human_status",
    {
      p_task_id: input.taskId,
      p_status: input.status,
      p_note: note.length > 0 ? note : null,
      p_expected_previous_status: input.expectedPreviousStatus,
    },
  );

  if (error) {
    const mapped = mapRpcError(error, { resultFound: true });
    if (mapped.code === "HUMAN_REVIEW_CONFLICT") {
      logHumanReviewUpdate({
        status: "conflict",
        previousStatus: input.expectedPreviousStatus,
        newStatus: input.status,
      });
    } else if (mapped.code === "HUMAN_REVIEW_PERMISSION_DENIED") {
      logHumanReviewUpdate({
        status: "forbidden",
        previousStatus: input.expectedPreviousStatus,
        newStatus: input.status,
      });
    } else {
      logHumanReviewUpdate({
        status: "failed",
        previousStatus: input.expectedPreviousStatus,
        newStatus: input.status,
      });
    }
    throw mapped;
  }

  const row = firstRpcRow(data);
  if (!row) {
    logHumanReviewDiagnostic({
      databaseCode: "empty_rpc_result",
      rpcFound: true,
      resultFound: true,
      mappedCode: "HUMAN_REVIEW_UPDATE_FAILED",
    });
    throw new HumanReviewServiceError(
      "HUMAN_REVIEW_UPDATE_FAILED",
      "人工复核保存失败，请稍后重试",
      502,
    );
  }

  logHumanReviewUpdate({
    status: "success",
    previousStatus: input.expectedPreviousStatus,
    newStatus: row.human_review_status,
    hasComment: note.length > 0,
    commentLength: note.length,
  });

  return mapHumanReviewFields(row);
}

export async function requireAuthForHumanReview(): Promise<{
  supabase: SupabaseServerClient;
}> {
  try {
    const auth = await requireAuthenticatedUser();
    return { supabase: auth.supabase };
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      throw new HumanReviewServiceError(
        "HUMAN_REVIEW_UNAUTHENTICATED",
        "当前没有有效登录会话",
        401,
      );
    }
    if (error instanceof AuthSessionError) {
      throw new HumanReviewServiceError(
        "HUMAN_REVIEW_UNKNOWN_ERROR",
        "登录会话校验失败，请刷新页面后重试",
        503,
      );
    }
    throw error;
  }
}

export { createDefaultHumanReview };
