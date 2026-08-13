import "server-only";

import { formatDateTimeStable } from "@/lib/history/format";
import {
  assertRequestAuthenticated,
  getRequestAuth,
} from "@/lib/auth/request-auth";
import {
  AuthSessionError,
  UnauthenticatedError,
} from "@/lib/auth/require-authenticated-user";
import { logActiveReviewTaskQuery } from "@/lib/review/active-review-task-log";
import { ACTIVE_REVIEW_QUERY_NAMES } from "@/lib/review/active-review-query-names";
import { reconcileStaleReviewTasks } from "@/lib/review/reconcile-stale-review-tasks";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import type { ActiveReviewTaskSnapshot } from "@/types/review-task-status";

export type GetActiveReviewTaskResult =
  | { status: "unauthenticated" }
  | { status: "session_error" }
  | { status: "data_unavailable" }
  | { status: "ok"; task: ActiveReviewTaskSnapshot | null };

function mapActiveStatus(
  status: string,
): ActiveReviewTaskSnapshot["status"] | null {
  if (status === "draft" || status === "processing") {
    return status;
  }
  return null;
}

function logActiveQuery(input: {
  status: Parameters<typeof logActiveReviewTaskQuery>[0]["status"];
  startedAt: number;
  errorCode?: string;
}): void {
  logActiveReviewTaskQuery({
    status: input.status,
    durationMs: Math.round(performance.now() - input.startedAt),
    errorCode: input.errorCode,
  });
}

export async function getActiveReviewTask(): Promise<GetActiveReviewTaskResult> {
  const startedAt = performance.now();

  try {
    const auth = await getRequestAuth();
    const { supabase } = assertRequestAuthenticated(auth);

    const staleResult = await reconcileStaleReviewTasks(supabase);
    if (!staleResult.ok) {
      logActiveQuery({
        status: "data-unavailable",
        startedAt,
        errorCode: "STALE_RPC_FAILED",
      });
      return { status: "data_unavailable" };
    }

    let taskQuery;
    try {
      taskQuery = await executeReadOnlySupabaseQuery({
        queryName: ACTIVE_REVIEW_QUERY_NAMES.TASK,
        query: (signal) =>
          supabase
            .from("review_tasks")
            .select("id, task_code, status, created_at, updated_at, started_at")
            .in("status", ["draft", "processing"])
            .order("updated_at", { ascending: false })
            .limit(5)
            .retry(false)
            .abortSignal(signal),
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        logActiveQuery({
          status: "data-unavailable",
          startedAt,
          errorCode: "READ_ONLY_QUERY_UNAVAILABLE",
        });
        return { status: "data_unavailable" };
      }
      throw error;
    }

    if (taskQuery.error) {
      logActiveQuery({
        status: "data-unavailable",
        startedAt,
        errorCode: taskQuery.error.code ?? "TASK_QUERY_ERROR",
      });
      return { status: "data_unavailable" };
    }

    const rows = (taskQuery.data ?? []) as Array<{
      id: string;
      task_code: string;
      status: string;
      created_at: string;
      updated_at: string;
      started_at: string | null;
    }>;
    if (rows.length === 0) {
      logActiveQuery({ status: "none", startedAt });
      return { status: "ok", task: null };
    }

    const sorted = [...rows].sort((a, b) => {
      const activityA = a.updated_at ?? a.started_at ?? a.created_at;
      const activityB = b.updated_at ?? b.started_at ?? b.created_at;
      return activityB.localeCompare(activityA);
    });

    const row = sorted[0];
    const mappedStatus = mapActiveStatus(row.status);
    if (!mappedStatus) {
      logActiveQuery({ status: "none", startedAt });
      return { status: "ok", task: null };
    }

    logActiveQuery({ status: "ok", startedAt });

    return {
      status: "ok",
      task: {
        taskId: row.id,
        taskCode: row.task_code,
        status: mappedStatus,
        createdAt: formatDateTimeStable(row.created_at),
        updatedAt: formatDateTimeStable(row.updated_at),
      },
    };
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logActiveQuery({
        status: "unauthenticated",
        startedAt,
        errorCode: "UNAUTHENTICATED",
      });
      return { status: "unauthenticated" };
    }
    if (error instanceof AuthSessionError) {
      logActiveQuery({
        status: "unauthenticated",
        startedAt,
        errorCode: "AUTH_SESSION_ERROR",
      });
      return { status: "session_error" };
    }
    logActiveQuery({
      status: "data-unavailable",
      startedAt,
      errorCode: "UNEXPECTED_ERROR",
    });
    return { status: "data_unavailable" };
  }
}
