import {
  HISTORY_DB_RISK_SORT_RANK,
  HISTORY_PAGE_SIZE,
  getHistoryRangeStartIso,
  humanReviewSortRank,
  sanitizeHistorySearchTerm,
  type HistoryListFilters,
} from "@/lib/history/filter-params";
import { logAuthorizationCheck } from "@/lib/auth/authorization-log";
import { logHistoryQuery } from "@/lib/auth/history-query-log";
import {
  assertRequestAuthenticated,
  getRequestAuth,
} from "@/lib/auth/request-auth";
import {
  AUTH_SESSION_UNAVAILABLE_MESSAGE,
  AuthSessionError,
  HISTORY_DATA_UNAVAILABLE_MESSAGE,
  HISTORY_DETAIL_LOAD_ERROR_MESSAGE,
  UnauthenticatedError,
  logAuthRegression,
} from "@/lib/auth/require-authenticated-user";
import {
  HISTORY_READ_QUERY_NAMES,
} from "@/lib/history/history-read-query-names";
import { mapReviewTaskRowToHistoryRecord } from "@/lib/history/mappers";
import { buildHistoryStats } from "@/lib/history/stats";
import {
  mapHumanReviewEventRow,
  type HumanReviewEventRecord,
  type HumanReviewEventRow,
} from "@/lib/review/human-review-events";
import { reconcileStaleReviewTasks } from "@/lib/review/reconcile-stale-review-tasks";
import { executeReadOnlySupabaseQuery } from "@/lib/supabase/execute-read-only-query";
import type {
  ReviewResultPayloadRow,
  ReviewResultRow,
  ReviewTaskRow,
} from "@/types/database";
import type { HistoryRecord, HistoryStat } from "@/types/history";
import type {
  PolicyReviewPayload,
  PolicyReviewSource,
} from "@/types/policy-review";

export type HistoryQueryResult = {
  records: HistoryRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
  filters: HistoryListFilters;
  stats: HistoryStat[];
  queryError: string | null;
  queryErrorCode: "AUTH_SESSION_ERROR" | "HISTORY_DATA_UNAVAILABLE" | null;
  resultsError: string | null;
  unauthenticated: boolean;
};

export type HistoryDetailErrorCode =
  | "AUTH_SESSION_ERROR"
  | "HISTORY_DATA_UNAVAILABLE";

export type HistoryDetailQueryResult =
  | { status: "unauthenticated" }
  | { status: "not_found" }
  | {
      status: "error";
      message: string;
      errorCode: HistoryDetailErrorCode;
      retryable: boolean;
    }
  | {
      status: "ok";
      record: HistoryRecord;
      answer: PolicyReviewPayload | null;
      sources: PolicyReviewSource[];
      humanReviewEvents: HumanReviewEventRecord[];
    };

const TASKS_READ_ERROR = HISTORY_DATA_UNAVAILABLE_MESSAGE;
const RESULTS_READ_ERROR = "部分风险分析结果暂时无法读取";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseAnswer(value: unknown): PolicyReviewPayload | null {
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

function parseSources(value: unknown): PolicyReviewSource[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(parseSource)
    .filter((item): item is PolicyReviewSource => item !== null)
    .sort((a, b) => a.rank - b.rank);
}

export async function getCurrentUserReviewHistory(
  filters: HistoryListFilters,
): Promise<HistoryQueryResult> {
  const empty = (partial?: Partial<HistoryQueryResult>): HistoryQueryResult => ({
    records: [],
    totalCount: 0,
    page: filters.page,
    pageSize: HISTORY_PAGE_SIZE,
    filters,
    stats: buildHistoryStats([]),
    queryError: null,
    queryErrorCode: null,
    resultsError: null,
    unauthenticated: false,
    ...partial,
  });

  try {
    const queryStarted = performance.now();
    let supabase;
    try {
      const auth = await getRequestAuth();
      ({ supabase } = assertRequestAuthenticated(auth));
      logAuthRegression({ route: "history-list", authenticated: true });
    } catch (error: unknown) {
      if (error instanceof UnauthenticatedError) {
        logAuthRegression({ route: "history-list", authenticated: false });
        return empty({ unauthenticated: true });
      }
      if (error instanceof AuthSessionError) {
        logHistoryQuery({
          status: "failed",
          durationMs: Math.round(performance.now() - queryStarted),
          errorCode: "AUTH_SESSION_ERROR",
        });
        return empty({
          queryError: AUTH_SESSION_UNAVAILABLE_MESSAGE,
          queryErrorCode: "AUTH_SESSION_ERROR",
        });
      }
      throw error;
    }

    await reconcileStaleReviewTasks(supabase);

    // 统计卡片：仅取轻量字段，不受列表筛选影响
    const statsQuery = await executeReadOnlySupabaseQuery({
      queryName: HISTORY_READ_QUERY_NAMES.LIST_TASK_STATS,
      query: (signal) =>
        supabase
          .from("review_tasks")
          .select("status, overall_risk, missing_fact_count")
          .retry(false)
          .abortSignal(signal),
    });

    let stats = buildHistoryStats([]);
    if (!statsQuery.error && statsQuery.data) {
      const rows = statsQuery.data as Array<{
        status: string;
        overall_risk: string | null;
        missing_fact_count: number;
      }>;
      const highRiskCount = rows.filter((row) => row.overall_risk === "high")
        .length;
      const needsInfoCount = rows.filter(
        (row) =>
          row.status === "needs_information" || row.missing_fact_count > 0,
      ).length;
      const completedCount = rows.filter(
        (row) => row.status === "completed",
      ).length;
      stats = [
        {
          id: "all",
          label: "全部任务",
          count: rows.length,
          description: "当前登录用户的审查任务总量",
        },
        {
          id: "high-risk",
          label: "高风险任务",
          count: highRiskCount,
          description: "综合风险评级为较高的任务",
        },
        {
          id: "missing",
          label: "待补充资料",
          count: needsInfoCount,
          description: "状态为待补充资料，或仍需补充事实的任务",
        },
        {
          id: "done",
          label: "已完成任务",
          count: completedCount,
          description: "已完成初步审查流程的任务",
        },
      ];
    }

    let reviewStatusTaskIds: string[] | null = null;
    if (filters.reviewStatus) {
      const payloadFilter = await executeReadOnlySupabaseQuery({
        queryName: HISTORY_READ_QUERY_NAMES.LIST_PAYLOAD_FILTER,
        query: (signal) =>
          supabase
            .from("review_result_payloads")
            .select("task_id")
            .eq("human_review_status", filters.reviewStatus)
            .retry(false)
            .abortSignal(signal),
      });

      if (payloadFilter.error) {
        logHistoryQuery({
          status: "failed",
          durationMs: Math.round(performance.now() - queryStarted),
          errorCode: "HISTORY_DATA_UNAVAILABLE",
        });
        return empty({
          stats,
          queryError: TASKS_READ_ERROR,
          queryErrorCode: "HISTORY_DATA_UNAVAILABLE",
        });
      }

      reviewStatusTaskIds = (payloadFilter.data ?? []).map(
        (row) => row.task_id as string,
      );

      if (reviewStatusTaskIds.length === 0) {
        return empty({ stats, filters: { ...filters, page: 1 } });
      }
    }

    let tasksQuery = supabase.from("review_tasks").select("*");

    if (reviewStatusTaskIds) {
      tasksQuery = tasksQuery.in("id", reviewStatusTaskIds);
    }

    const safeSearch = sanitizeHistorySearchTerm(filters.q);
    if (safeSearch.length > 0) {
      const pattern = `%${safeSearch}%`;
      tasksQuery = tasksQuery.or(
        `policy_name.ilike."${pattern}",issuing_authority.ilike."${pattern}"`,
      );
    }

    if (filters.riskLevel) {
      tasksQuery = tasksQuery.eq("overall_risk", filters.riskLevel);
    }

    if (filters.range) {
      tasksQuery = tasksQuery.gte(
        "created_at",
        getHistoryRangeStartIso(filters.range),
      );
    }

    // 先取筛选后的全量候选（当前用户 RLS 已限制），再在服务端排序分页。
    // 风险/待复核排序依赖 payload，无法仅用单表 order 完成。
    if (filters.sort === "oldest") {
      tasksQuery = tasksQuery.order("created_at", { ascending: true });
    } else {
      tasksQuery = tasksQuery.order("created_at", { ascending: false });
    }

    const tasksResult = await executeReadOnlySupabaseQuery({
      queryName: HISTORY_READ_QUERY_NAMES.LIST_TASKS,
      query: (signal) => tasksQuery.retry(false).abortSignal(signal),
    });

    if (tasksResult.error) {
      logHistoryQuery({
        status: "failed",
        durationMs: Math.round(performance.now() - queryStarted),
        errorCode: "HISTORY_DATA_UNAVAILABLE",
      });
      return empty({
        stats,
        queryError: TASKS_READ_ERROR,
        queryErrorCode: "HISTORY_DATA_UNAVAILABLE",
      });
    }

    let tasks = (tasksResult.data ?? []) as ReviewTaskRow[];

    if (tasks.length === 0) {
      return empty({ stats });
    }

    const taskIds = tasks.map((task) => task.id);
    const [resultsQuery, payloadsQuery] = await Promise.all([
      executeReadOnlySupabaseQuery({
        queryName: HISTORY_READ_QUERY_NAMES.LIST_RESULTS,
        query: (signal) =>
          supabase
            .from("review_results")
            .select("*")
            .in("task_id", taskIds)
            .order("sequence_number", { ascending: true })
            .retry(false)
            .abortSignal(signal),
      }),
      executeReadOnlySupabaseQuery({
        queryName: HISTORY_READ_QUERY_NAMES.LIST_PAYLOADS,
        query: (signal) =>
          supabase
            .from("review_result_payloads")
            .select("*")
            .in("task_id", taskIds)
            .retry(false)
            .abortSignal(signal),
      }),
    ]);

    let results: ReviewResultRow[] = [];
    let payloads: ReviewResultPayloadRow[] = [];
    let resultsError: string | null = null;

    if (resultsQuery.error && payloadsQuery.error) {
      resultsError = RESULTS_READ_ERROR;
    } else {
      if (!resultsQuery.error) {
        results = (resultsQuery.data ?? []) as ReviewResultRow[];
      }
      if (!payloadsQuery.error) {
        payloads = (payloadsQuery.data ?? []) as ReviewResultPayloadRow[];
      } else if (resultsQuery.error) {
        resultsError = RESULTS_READ_ERROR;
      }
    }

    const resultsByTask = new Map<string, ReviewResultRow[]>();
    for (const result of results) {
      const list = resultsByTask.get(result.task_id) ?? [];
      list.push(result);
      resultsByTask.set(result.task_id, list);
    }

    const payloadByTask = new Map<string, ReviewResultPayloadRow>();
    for (const payload of payloads) {
      payloadByTask.set(payload.task_id, payload);
    }

    if (filters.sort === "risk") {
      tasks = [...tasks].sort((a, b) => {
        const rankA = HISTORY_DB_RISK_SORT_RANK[a.overall_risk ?? ""] ?? 0;
        const rankB = HISTORY_DB_RISK_SORT_RANK[b.overall_risk ?? ""] ?? 0;
        if (rankB !== rankA) return rankB - rankA;
        return b.created_at.localeCompare(a.created_at);
      });
    } else if (filters.sort === "pending") {
      tasks = [...tasks].sort((a, b) => {
        const statusA = payloadByTask.get(a.id)?.human_review_status ?? null;
        const statusB = payloadByTask.get(b.id)?.human_review_status ?? null;
        const rankA = humanReviewSortRank(statusA);
        const rankB = humanReviewSortRank(statusB);
        if (rankA !== rankB) return rankA - rankB;
        return b.created_at.localeCompare(a.created_at);
      });
    }

    const totalCount = tasks.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / HISTORY_PAGE_SIZE));
    const page = Math.min(filters.page, totalPages);
    const start = (page - 1) * HISTORY_PAGE_SIZE;
    const pageTasks = tasks.slice(start, start + HISTORY_PAGE_SIZE);

    const records = pageTasks.map((task) =>
      mapReviewTaskRowToHistoryRecord(task, resultsByTask.get(task.id) ?? [], {
        resultsUnavailable: resultsError !== null,
        payload: payloadByTask.get(task.id) ?? null,
      }),
    );

    logHistoryQuery({
      status: "ok",
      durationMs: Math.round(performance.now() - queryStarted),
    });

    return {
      records,
      totalCount,
      page,
      pageSize: HISTORY_PAGE_SIZE,
      filters: { ...filters, page },
      stats,
      queryError: null,
      queryErrorCode: null,
      resultsError,
      unauthenticated: false,
    };
  } catch {
    logHistoryQuery({
      status: "failed",
      durationMs: 0,
      errorCode: "HISTORY_DATA_UNAVAILABLE",
    });
    return empty({
      queryError: TASKS_READ_ERROR,
      queryErrorCode: "HISTORY_DATA_UNAVAILABLE",
    });
  }
}

/**
 * 加载当前用户单条审查记录详情（含结构化结果与来源）。
 * 不存在或不属于当前用户时返回 not_found，不泄露内部错误细节。
 */
export async function getCurrentUserReviewHistoryDetail(
  taskId: string,
): Promise<HistoryDetailQueryResult> {
  if (!taskId || !UUID_PATTERN.test(taskId)) {
    return { status: "not_found" };
  }

  try {
    const queryStarted = performance.now();
    let supabase;
    let userId;
    try {
      const auth = await getRequestAuth();
      const resolved = assertRequestAuthenticated(auth);
      supabase = resolved.supabase;
      userId = resolved.user.id;
      logAuthRegression({ route: "history-detail", authenticated: true });
    } catch (error: unknown) {
      if (error instanceof UnauthenticatedError) {
        logAuthRegression({ route: "history-detail", authenticated: false });
        return { status: "unauthenticated" };
      }
      if (error instanceof AuthSessionError) {
        logHistoryQuery({
          status: "failed",
          durationMs: Math.round(performance.now() - queryStarted),
          errorCode: "AUTH_SESSION_ERROR",
        });
        return {
          status: "error",
          message: AUTH_SESSION_UNAVAILABLE_MESSAGE,
          errorCode: "AUTH_SESSION_ERROR",
          retryable: true,
        };
      }
      throw error;
    }

    const taskQuery = await executeReadOnlySupabaseQuery({
      queryName: HISTORY_READ_QUERY_NAMES.DETAIL_TASK,
      query: (signal) =>
        supabase
          .from("review_tasks")
          .select("*")
          .eq("id", taskId)
          .retry(false)
          .abortSignal(signal)
          .maybeSingle(),
    });

    if (taskQuery.error) {
      logHistoryQuery({
        status: "failed",
        durationMs: Math.round(performance.now() - queryStarted),
        errorCode: "HISTORY_DATA_UNAVAILABLE",
      });
      return {
        status: "error",
        message: HISTORY_DETAIL_LOAD_ERROR_MESSAGE,
        errorCode: "HISTORY_DATA_UNAVAILABLE",
        retryable: true,
      };
    }

    if (!taskQuery.data) {
      logAuthorizationCheck({ resource: "review", allowed: false });
      return { status: "not_found" };
    }

    const task = taskQuery.data as ReviewTaskRow;
    if (task.user_id !== userId) {
      logAuthorizationCheck({ resource: "review", allowed: false });
      return { status: "not_found" };
    }

    logAuthorizationCheck({ resource: "review", allowed: true });

    const [resultsQuery, payloadsQuery, eventsQuery] = await Promise.all([
      executeReadOnlySupabaseQuery({
        queryName: HISTORY_READ_QUERY_NAMES.DETAIL_RESULTS,
        query: (signal) =>
          supabase
            .from("review_results")
            .select("*")
            .eq("task_id", taskId)
            .order("sequence_number", { ascending: true })
            .retry(false)
            .abortSignal(signal),
      }),
      executeReadOnlySupabaseQuery({
        queryName: HISTORY_READ_QUERY_NAMES.DETAIL_PAYLOAD,
        query: (signal) =>
          supabase
            .from("review_result_payloads")
            .select("*")
            .eq("task_id", taskId)
            .retry(false)
            .abortSignal(signal)
            .maybeSingle(),
      }),
      executeReadOnlySupabaseQuery({
        queryName: HISTORY_READ_QUERY_NAMES.DETAIL_HUMAN_REVIEW_EVENTS,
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

    if (eventsQuery.error) {
      logHistoryQuery({
        status: "failed",
        durationMs: Math.round(performance.now() - queryStarted),
        errorCode: "HISTORY_DATA_UNAVAILABLE",
      });
      return {
        status: "error",
        message: HISTORY_DETAIL_LOAD_ERROR_MESSAGE,
        errorCode: "HISTORY_DATA_UNAVAILABLE",
        retryable: true,
      };
    }

    const results = resultsQuery.error
      ? []
      : ((resultsQuery.data ?? []) as ReviewResultRow[]);
    const payload = payloadsQuery.error
      ? null
      : ((payloadsQuery.data as ReviewResultPayloadRow | null) ?? null);

    const record = mapReviewTaskRowToHistoryRecord(task, results, {
      resultsUnavailable: Boolean(resultsQuery.error && payloadsQuery.error),
      payload,
    });

    const answer = payload ? parseAnswer(payload.result_json) : null;
    const sources = payload ? parseSources(payload.citations_json) : [];
    const humanReviewEvents = parseHumanReviewEvents(eventsQuery.data);

    logHistoryQuery({
      status: "ok",
      durationMs: Math.round(performance.now() - queryStarted),
    });

    return {
      status: "ok",
      record,
      answer,
      sources,
      humanReviewEvents,
    };
  } catch {
    logHistoryQuery({
      status: "failed",
      durationMs: 0,
      errorCode: "HISTORY_DATA_UNAVAILABLE",
    });
    return {
      status: "error",
      message: HISTORY_DETAIL_LOAD_ERROR_MESSAGE,
      errorCode: "HISTORY_DATA_UNAVAILABLE",
      retryable: true,
    };
  }
}
