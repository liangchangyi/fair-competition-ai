import "server-only";

import { getRequestAuth } from "@/lib/auth/request-auth";
import {
  DASHBOARD_QUERY_NAMES,
  DASHBOARD_SUMMARY_UNAVAILABLE_MESSAGE,
} from "@/lib/dashboard/dashboard-query-names";
import { logDashboardSummary } from "@/lib/dashboard/dashboard-summary-log";
import { isDashboardJoinFallbackError } from "@/lib/dashboard/is-dashboard-join-fallback-error";
import { HISTORY_DB_RISK_SORT_RANK } from "@/lib/history/filter-params";
import { formatDateTimeStable } from "@/lib/history/format";
import { mapOverallRiskLabel } from "@/lib/history/labels";
import { MissingSupabaseEnvError } from "@/lib/supabase/env";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "@/lib/supabase/execute-read-only-query";
import type { createClient } from "@/lib/supabase/server";
import type {
  DashboardActionItem,
  ReviewDashboardActionItemsResult,
  ReviewDashboardCounts,
  ReviewDashboardCountsResult,
} from "@/types/dashboard";
import { isHumanReviewStatus } from "@/types/human-review";

const ERROR_MESSAGE = DASHBOARD_SUMMARY_UNAVAILABLE_MESSAGE;
const ERROR_CODE = "DASHBOARD_SUMMARY_FAILED" as const;
const ACTION_CANDIDATE_LIMIT = 20;
const ACTION_RESULT_LIMIT = 5;
/** 五项 COUNT 有限并发，避免弱网下五路齐发导致超时风暴。 */
export const DASHBOARD_COUNT_QUERY_CONCURRENCY = 2;

function safeDatabaseCode(code: string | null | undefined): string {
  const trimmed = typeof code === "string" ? code.trim() : "";
  return trimmed.length > 0 ? trimmed : "READ_ONLY_QUERY_UNAVAILABLE";
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (true) {
      const current = nextIndex;
      nextIndex += 1;
      if (current >= items.length) {
        return;
      }
      results[current] = await mapper(items[current], current);
    }
  }

  await Promise.all(
    Array.from({ length: limit }, () => worker()),
  );
  return results;
}

export type DashboardSupabaseClient = Awaited<ReturnType<typeof createClient>>;

function failureCounts(durationMs?: number): ReviewDashboardCountsResult {
  logDashboardSummary({
    status: "data-unavailable",
    durationMs,
    errorCode: ERROR_CODE,
  });
  return {
    status: "error",
    message: ERROR_MESSAGE,
    code: ERROR_CODE,
  };
}

function failureActions(durationMs?: number): ReviewDashboardActionItemsResult {
  logDashboardSummary({
    status: "data-unavailable",
    durationMs,
    errorCode: ERROR_CODE,
  });
  return {
    status: "error",
    message: ERROR_MESSAGE,
    code: ERROR_CODE,
  };
}

function actionPriority(item: {
  overallRiskRaw: string | null;
  humanReviewStatus: string;
}): number {
  if (
    item.overallRiskRaw === "high" &&
    item.humanReviewStatus === "pending"
  ) {
    return 0;
  }
  if (item.humanReviewStatus === "needs_revision") {
    return 1;
  }
  if (item.humanReviewStatus === "pending") {
    return 2;
  }
  return 3;
}

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

const DASHBOARD_SLOW_MS = 1500;

/** 开发环境性能诊断；慢查询用 warn，避免误报 Console Error */
function logDashboardSuccess(message: string, durationMs?: number): void {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  if (durationMs !== undefined && durationMs >= DASHBOARD_SLOW_MS) {
    console.warn(message);
    return;
  }

  console.debug(message);
}

/** 已处理的数据服务故障：用 warn，避免 Next.js 开发错误浮层。 */
function logDashboardHandledFailure(message: string): void {
  console.warn(message);
}

/** 未预期程序错误才使用 console.error。 */
function logDashboardUnexpectedError(message: string): void {
  console.error(message);
}

type TaskLite = {
  id: string;
  task_code: string;
  policy_name: string;
  issuing_authority: string | null;
  overall_risk: string | null;
  created_at: string;
  completed_at: string | null;
};

function toActionItem(
  task: TaskLite,
  humanReviewStatus: string,
): { item: DashboardActionItem; sortTimeIso: string } | null {
  if (!isHumanReviewStatus(humanReviewStatus)) return null;
  if (humanReviewStatus === "confirmed") return null;

  const sortTimeIso = task.completed_at ?? task.created_at;
  return {
    sortTimeIso,
    item: {
      taskId: task.id,
      taskCode: task.task_code,
      policyName: task.policy_name,
      authority: task.issuing_authority?.trim() || "未填写",
      overallRisk: mapOverallRiskLabel(task.overall_risk),
      overallRiskRaw: task.overall_risk,
      humanReviewStatus,
      reviewedAtLabel: formatDateTimeStable(sortTimeIso),
      actionLabel:
        humanReviewStatus === "needs_revision" ? "继续处理" : "去复核",
    },
  };
}

function sortActionCandidates(
  entries: Array<{ item: DashboardActionItem; sortTimeIso: string }>,
): DashboardActionItem[] {
  entries.sort((a, b) => {
    const priorityDiff =
      actionPriority({
        overallRiskRaw: a.item.overallRiskRaw,
        humanReviewStatus: a.item.humanReviewStatus,
      }) -
      actionPriority({
        overallRiskRaw: b.item.overallRiskRaw,
        humanReviewStatus: b.item.humanReviewStatus,
      });
    if (priorityDiff !== 0) return priorityDiff;

    const riskDiff =
      (HISTORY_DB_RISK_SORT_RANK[b.item.overallRiskRaw ?? ""] ?? 0) -
      (HISTORY_DB_RISK_SORT_RANK[a.item.overallRiskRaw ?? ""] ?? 0);
    if (riskDiff !== 0) return riskDiff;

    return b.sortTimeIso.localeCompare(a.sortTimeIso);
  });

  return entries.slice(0, ACTION_RESULT_LIMIT).map((entry) => entry.item);
}

function normalizeJoinedTask(
  value: TaskLite | TaskLite[] | null | undefined,
): TaskLite | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function buildJoinActionItemsFromRows(
  rows: Array<{
    task_id: string;
    human_review_status: string;
    review_tasks: TaskLite | TaskLite[];
  }>,
): DashboardActionItem[] {
  const entries: Array<{ item: DashboardActionItem; sortTimeIso: string }> =
    [];

  for (const row of rows) {
    const task = normalizeJoinedTask(row.review_tasks);
    if (!task) continue;
    const mapped = toActionItem(task, row.human_review_status);
    if (mapped) entries.push(mapped);
  }

  return sortActionCandidates(entries);
}

async function fetchReviewDashboardActionItemsFallback(
  supabase: DashboardSupabaseClient,
  actionStarted: number,
  totalStarted: number,
): Promise<ReviewDashboardActionItemsResult> {
  let payloadsResult;
  try {
    payloadsResult = await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.TODO_PAYLOADS_FALLBACK,
      query: (signal) =>
        supabase
          .from("review_result_payloads")
          .select("task_id, human_review_status")
          .in("human_review_status", ["pending", "needs_revision"])
          .order("updated_at", { ascending: false })
          .limit(ACTION_CANDIDATE_LIMIT)
          .retry(false)
          .abortSignal(signal),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logDashboardHandledFailure(
        `operation=dashboard-action-items code=${ERROR_CODE} databaseCode=${safeDatabaseCode(error.causeCode)} query=${error.queryName} dashboard-action-items-ms=${elapsedMs(actionStarted)} dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
      return failureActions(elapsedMs(totalStarted));
    }
    throw error;
  }

  if (payloadsResult.error) {
    logDashboardHandledFailure(
      `operation=dashboard-action-items code=${ERROR_CODE} databaseCode=${safeDatabaseCode(payloadsResult.error.code)} dashboard-action-items-ms=${elapsedMs(actionStarted)} dashboard-total-ms=${elapsedMs(totalStarted)}`,
    );
    return failureActions(elapsedMs(totalStarted));
  }

  const payloads = (payloadsResult.data ?? []) as Array<{
    task_id: string;
    human_review_status: string;
  }>;

  if (payloads.length === 0) {
    const totalMs = elapsedMs(totalStarted);
    logDashboardSuccess(
      `operation=dashboard-action-items status=ok mode=fallback dashboard-action-items-ms=${elapsedMs(actionStarted)} dashboard-total-ms=${totalMs}`,
      totalMs,
    );
    logDashboardSummary({ status: "ok", durationMs: totalMs });
    return { status: "ok", actionItems: [] };
  }

  const statusByTask = new Map(
    payloads.map((row) => [row.task_id, row.human_review_status]),
  );

  let tasksResult;
  try {
    tasksResult = await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.TODO_TASKS_FALLBACK,
      query: (signal) =>
        supabase
          .from("review_tasks")
          .select(
            "id, task_code, policy_name, issuing_authority, overall_risk, created_at, completed_at, status",
          )
          .in("id", [...statusByTask.keys()])
          .eq("status", "completed")
          .retry(false)
          .abortSignal(signal),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logDashboardHandledFailure(
        `operation=dashboard-action-items code=${ERROR_CODE} databaseCode=${safeDatabaseCode(error.causeCode)} query=${error.queryName} dashboard-action-items-ms=${elapsedMs(actionStarted)} dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
      return failureActions(elapsedMs(totalStarted));
    }
    throw error;
  }

  if (tasksResult.error) {
    logDashboardHandledFailure(
      `operation=dashboard-action-items code=${ERROR_CODE} databaseCode=${safeDatabaseCode(tasksResult.error.code)} dashboard-action-items-ms=${elapsedMs(actionStarted)} dashboard-total-ms=${elapsedMs(totalStarted)}`,
    );
    return failureActions(elapsedMs(totalStarted));
  }

  const entries: Array<{ item: DashboardActionItem; sortTimeIso: string }> =
    [];
  for (const task of (tasksResult.data ?? []) as TaskLite[]) {
    const rawStatus = statusByTask.get(task.id);
    if (!rawStatus) continue;
    const mapped = toActionItem(task, rawStatus);
    if (mapped) entries.push(mapped);
  }

  const actionItems = sortActionCandidates(entries);
  const actionMs = elapsedMs(actionStarted);
  const totalMs = elapsedMs(totalStarted);
  logDashboardSuccess(
    `operation=dashboard-action-items status=ok mode=fallback dashboard-action-items-ms=${actionMs} dashboard-total-ms=${totalMs}`,
    totalMs,
  );
  logDashboardSummary({ status: "ok", durationMs: totalMs });
  return { status: "ok", actionItems };
}

/**
 * 五项统计 count（head:true），有限并发执行；不拉取完整记录。
 * 调用方须已完成认证并传入同一 Supabase 客户端。
 */
export async function fetchReviewDashboardCounts(
  supabase: DashboardSupabaseClient,
): Promise<ReviewDashboardCountsResult> {
  const totalStarted = performance.now();

  try {
    const sevenDaysAgoIso = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const countJobs: Array<{
      key: keyof ReviewDashboardCounts;
      run: () => Promise<ReadOnlyPostgrestResult>;
    }> = [
      {
        key: "total",
        run: () =>
          executeReadOnlySupabaseQuery({
            queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT,
            query: (signal) =>
              supabase
                .from("review_tasks")
                .select("id", { count: "exact", head: true })
                .retry(false)
                .abortSignal(signal),
          }),
      },
      {
        key: "pending",
        run: () =>
          executeReadOnlySupabaseQuery({
            queryName: DASHBOARD_QUERY_NAMES.PENDING_COUNT,
            query: (signal) =>
              supabase
                .from("review_result_payloads")
                .select("task_id", { count: "exact", head: true })
                .eq("human_review_status", "pending")
                .retry(false)
                .abortSignal(signal),
          }),
      },
      {
        key: "needsRevision",
        run: () =>
          executeReadOnlySupabaseQuery({
            queryName: DASHBOARD_QUERY_NAMES.NEEDS_REVISION_COUNT,
            query: (signal) =>
              supabase
                .from("review_result_payloads")
                .select("task_id", { count: "exact", head: true })
                .eq("human_review_status", "needs_revision")
                .retry(false)
                .abortSignal(signal),
          }),
      },
      {
        key: "highRisk",
        run: () =>
          executeReadOnlySupabaseQuery({
            queryName: DASHBOARD_QUERY_NAMES.HIGH_RISK_COUNT,
            query: (signal) =>
              supabase
                .from("review_tasks")
                .select("id", { count: "exact", head: true })
                .eq("overall_risk", "high")
                .retry(false)
                .abortSignal(signal),
          }),
      },
      {
        key: "recentSevenDays",
        run: () =>
          executeReadOnlySupabaseQuery({
            queryName: DASHBOARD_QUERY_NAMES.RECENT_SEVEN_DAYS_COUNT,
            query: (signal) =>
              supabase
                .from("review_tasks")
                .select("id", { count: "exact", head: true })
                .gte("created_at", sevenDaysAgoIso)
                .retry(false)
                .abortSignal(signal),
          }),
      },
    ];

    const countsStarted = performance.now();
    const countResults = await mapWithConcurrency(
      countJobs,
      DASHBOARD_COUNT_QUERY_CONCURRENCY,
      (job) => job.run(),
    );
    const countsMs = elapsedMs(countsStarted);

    const totalResult = countResults[0];
    const pendingResult = countResults[1];
    const needsRevisionResult = countResults[2];
    const highRiskResult = countResults[3];
    const recentResult = countResults[4];

    if (
      totalResult.error ||
      pendingResult.error ||
      needsRevisionResult.error ||
      highRiskResult.error ||
      recentResult.error
    ) {
      const code = safeDatabaseCode(
        totalResult.error?.code ||
          pendingResult.error?.code ||
          needsRevisionResult.error?.code ||
          highRiskResult.error?.code ||
          recentResult.error?.code,
      );
      logDashboardHandledFailure(
        `operation=dashboard-counts code=${ERROR_CODE} databaseCode=${code} dashboard-counts-ms=${countsMs} dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
      return failureCounts(elapsedMs(totalStarted));
    }

    const counts: ReviewDashboardCounts = {
      total: totalResult.count ?? 0,
      pending: pendingResult.count ?? 0,
      needsRevision: needsRevisionResult.count ?? 0,
      highRisk: highRiskResult.count ?? 0,
      recentSevenDays: recentResult.count ?? 0,
    };

    const totalMs = elapsedMs(totalStarted);
    logDashboardSuccess(
      `operation=dashboard-counts status=ok concurrency=${DASHBOARD_COUNT_QUERY_CONCURRENCY} dashboard-counts-ms=${countsMs} dashboard-total-ms=${totalMs}`,
      totalMs,
    );
    logDashboardSummary({ status: "ok", durationMs: totalMs });

    return { status: "ok", counts };
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logDashboardHandledFailure(
        `operation=dashboard-counts code=${ERROR_CODE} databaseCode=${safeDatabaseCode(error.causeCode)} query=${error.queryName} dashboard-counts-ms=${elapsedMs(totalStarted)} dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
      return failureCounts(elapsedMs(totalStarted));
    }

    if (error instanceof MissingSupabaseEnvError) {
      logDashboardHandledFailure(
        `operation=dashboard-counts code=${ERROR_CODE} reason=missing_env dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
    } else {
      logDashboardUnexpectedError(
        `operation=dashboard-counts code=${ERROR_CODE} reason=unknown dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
    }
    return failureCounts(elapsedMs(totalStarted));
  }
}

/**
 * 待办轻量列表：联表一次读取候选，排序后返回 5 条。
 * 失败时回退为 payload + task 两次轻量查询（不拉全文/JSON）。
 */
export async function fetchReviewDashboardActionItems(
  supabase: DashboardSupabaseClient,
): Promise<ReviewDashboardActionItemsResult> {
  const totalStarted = performance.now();

  try {
    const actionStarted = performance.now();
    let joined;
    try {
      joined = await executeReadOnlySupabaseQuery({
        queryName: DASHBOARD_QUERY_NAMES.TODO_JOIN,
        query: (signal) =>
          supabase
            .from("review_result_payloads")
            .select(
              `
        task_id,
        human_review_status,
        review_tasks!inner (
          id,
          task_code,
          policy_name,
          issuing_authority,
          overall_risk,
          created_at,
          completed_at,
          status
        )
      `,
            )
            .in("human_review_status", ["pending", "needs_revision"])
            .eq("review_tasks.status", "completed")
            .order("updated_at", { ascending: false })
            .limit(ACTION_CANDIDATE_LIMIT)
            .retry(false)
            .abortSignal(signal),
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        logDashboardHandledFailure(
          `operation=dashboard-action-items code=${ERROR_CODE} databaseCode=${safeDatabaseCode(error.causeCode)} query=${error.queryName} dashboard-action-items-ms=${elapsedMs(actionStarted)} dashboard-total-ms=${elapsedMs(totalStarted)}`,
        );
        return failureActions(elapsedMs(totalStarted));
      }
      throw error;
    }

    if (!joined.error && joined.data) {
      const actionItems = buildJoinActionItemsFromRows(
        joined.data as unknown as Array<{
          task_id: string;
          human_review_status: string;
          review_tasks: TaskLite | TaskLite[];
        }>,
      );
      const actionMs = elapsedMs(actionStarted);
      const totalMs = elapsedMs(totalStarted);
      logDashboardSuccess(
        `operation=dashboard-action-items status=ok mode=join dashboard-action-items-ms=${actionMs} dashboard-total-ms=${totalMs}`,
        totalMs,
      );
      logDashboardSummary({ status: "ok", durationMs: totalMs });
      return { status: "ok", actionItems };
    }

    if (
      joined.error &&
      isDashboardJoinFallbackError(joined.error, joined.status)
    ) {
      const joinCode = joined.error.code ?? "unknown";
      if (process.env.NODE_ENV === "development") {
        console.debug(
          `operation=dashboard-action-items mode=join-fallback databaseCode=${joinCode}`,
        );
      }
      return fetchReviewDashboardActionItemsFallback(
        supabase,
        actionStarted,
        totalStarted,
      );
    }

    if (joined.error) {
      logDashboardHandledFailure(
        `operation=dashboard-action-items code=${ERROR_CODE} databaseCode=${safeDatabaseCode(joined.error.code)} dashboard-action-items-ms=${elapsedMs(actionStarted)} dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
      return failureActions(elapsedMs(totalStarted));
    }

    const actionMs = elapsedMs(actionStarted);
    const totalMs = elapsedMs(totalStarted);
    logDashboardSuccess(
      `operation=dashboard-action-items status=ok mode=join dashboard-action-items-ms=${actionMs} dashboard-total-ms=${totalMs}`,
      totalMs,
    );
    logDashboardSummary({ status: "ok", durationMs: totalMs });
    return { status: "ok", actionItems: [] };
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logDashboardHandledFailure(
        `operation=dashboard-action-items code=${ERROR_CODE} databaseCode=${safeDatabaseCode(error.causeCode)} query=${error.queryName} dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
      return failureActions(elapsedMs(totalStarted));
    }

    if (error instanceof MissingSupabaseEnvError) {
      logDashboardHandledFailure(
        `operation=dashboard-action-items code=${ERROR_CODE} reason=missing_env dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
    } else {
      logDashboardUnexpectedError(
        `operation=dashboard-action-items code=${ERROR_CODE} reason=unknown dashboard-total-ms=${elapsedMs(totalStarted)}`,
      );
    }
    return failureActions(elapsedMs(totalStarted));
  }
}

/** 首页工作台：单次认证并记录安全耗时 */
export async function authenticateDashboardRequest(): Promise<
  Awaited<ReturnType<typeof getRequestAuth>> & { authMs: number }
> {
  const authStarted = performance.now();
  const auth = await getRequestAuth();
  const authMs = elapsedMs(authStarted);

  if (auth.error || !auth.user) {
    if (process.env.NODE_ENV === "development") {
      console.debug(
        `operation=dashboard-gate dashboard-auth-ms=${authMs} status=unauthenticated`,
      );
    }
    logDashboardSummary({ status: "unauthenticated", durationMs: authMs });
  } else {
    logDashboardSuccess(
      `operation=dashboard-gate dashboard-auth-ms=${authMs} status=authenticated`,
      authMs,
    );
  }

  return { ...auth, authMs };
}

/** 同请求内认证一次（React cache 去重），供独立入口兼容使用 */
export async function getReviewDashboardCounts(): Promise<ReviewDashboardCountsResult> {
  const authStarted = performance.now();
  const { supabase, user, error: userError } = await getRequestAuth();
  const authMs = elapsedMs(authStarted);

  if (userError || !user) {
    if (process.env.NODE_ENV === "development") {
      console.debug(
        `operation=dashboard-counts dashboard-auth-ms=${authMs} status=unauthenticated`,
      );
    }
    logDashboardSummary({ status: "unauthenticated", durationMs: authMs });
    return { status: "unauthenticated" };
  }

  logDashboardSuccess(
    `operation=dashboard-counts dashboard-auth-ms=${authMs} status=authenticated`,
    authMs,
  );
  return fetchReviewDashboardCounts(supabase);
}

/** 同请求内认证一次（React cache 去重），供独立入口兼容使用 */
export async function getReviewDashboardActionItems(): Promise<ReviewDashboardActionItemsResult> {
  const authStarted = performance.now();
  const { supabase, user, error: userError } = await getRequestAuth();
  const authMs = elapsedMs(authStarted);

  if (userError || !user) {
    if (process.env.NODE_ENV === "development") {
      console.debug(
        `operation=dashboard-action-items dashboard-auth-ms=${authMs} status=unauthenticated`,
      );
    }
    logDashboardSummary({ status: "unauthenticated", durationMs: authMs });
    return { status: "unauthenticated" };
  }

  logDashboardSuccess(
    `operation=dashboard-action-items dashboard-auth-ms=${authMs} status=authenticated`,
    authMs,
  );
  return fetchReviewDashboardActionItems(supabase);
}
