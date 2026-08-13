import "server-only";

import { formatDateTimeStable } from "@/lib/history/format";
import { logAuthorizationCheck } from "@/lib/auth/authorization-log";
import {
  AuthSessionError,
  UnauthenticatedError,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import { logReviewTaskStatusQuery } from "@/lib/review/review-task-status-log";
import {
  isActiveReviewTaskStatus,
  isTerminalReviewTaskStatus,
} from "@/lib/review/review-task-polling-config";
import { REVIEW_TASK_STATUS_QUERY_NAMES } from "@/lib/review/review-task-status-query-names";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import type {
  ReviewTaskPollStatus,
  ReviewTaskStatusPayload,
} from "@/types/review-task-status";

export type GetReviewTaskStatusResult =
  | { kind: "unauthenticated" }
  | { kind: "session_error" }
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "data_unavailable" }
  | { kind: "ok"; payload: ReviewTaskStatusPayload };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapDbStatus(status: string): ReviewTaskPollStatus | null {
  if (
    isActiveReviewTaskStatus(status) ||
    isTerminalReviewTaskStatus(status)
  ) {
    return status;
  }
  return null;
}

function logStatusQuery(input: {
  status: Parameters<typeof logReviewTaskStatusQuery>[0]["status"];
  startedAt: number;
  taskStatus?: ReviewTaskPollStatus;
  errorCode?: string;
}): void {
  logReviewTaskStatusQuery({
    status: input.status,
    durationMs: Math.round(performance.now() - input.startedAt),
    taskStatus: input.taskStatus,
    errorCode: input.errorCode,
  });
}

export async function getReviewTaskStatus(
  taskId: string,
): Promise<GetReviewTaskStatusResult> {
  const startedAt = performance.now();

  if (!taskId || !UUID_PATTERN.test(taskId)) {
    logStatusQuery({ status: "not-found", startedAt });
    return { kind: "not_found" };
  }

  try {
    const { supabase, user } = await requireAuthenticatedUser();

    let taskQuery;
    try {
      taskQuery = await executeReadOnlySupabaseQuery({
        queryName: REVIEW_TASK_STATUS_QUERY_NAMES.TASK,
        query: (signal) =>
          supabase
            .from("review_tasks")
            .select("id, user_id, status, error_message, updated_at")
            .eq("id", taskId)
            .retry(false)
            .abortSignal(signal)
            .maybeSingle(),
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        logStatusQuery({
          status: "data-unavailable",
          startedAt,
          errorCode: "READ_ONLY_QUERY_UNAVAILABLE",
        });
        return { kind: "data_unavailable" };
      }
      throw error;
    }

    if (taskQuery.error) {
      logStatusQuery({
        status: "data-unavailable",
        startedAt,
        errorCode: taskQuery.error.code ?? "TASK_QUERY_ERROR",
      });
      return { kind: "data_unavailable" };
    }

    if (!taskQuery.data) {
      logStatusQuery({ status: "not-found", startedAt });
      return { kind: "not_found" };
    }

    const task = taskQuery.data;

    if (task.user_id !== user.id) {
      logAuthorizationCheck({ resource: "review", allowed: false });
      logStatusQuery({ status: "forbidden", startedAt });
      return { kind: "forbidden" };
    }

    logAuthorizationCheck({ resource: "review", allowed: true });

    const mappedStatus = mapDbStatus(task.status);
    if (!mappedStatus) {
      logStatusQuery({ status: "not-found", startedAt });
      return { kind: "not_found" };
    }

    let resultAvailable = false;
    if (mappedStatus === "completed") {
      let payloadQuery;
      try {
        payloadQuery = await executeReadOnlySupabaseQuery({
          queryName: REVIEW_TASK_STATUS_QUERY_NAMES.PAYLOAD,
          query: (signal) =>
            supabase
              .from("review_result_payloads")
              .select("id")
              .eq("task_id", taskId)
              .retry(false)
              .abortSignal(signal)
              .maybeSingle(),
        });
      } catch (error: unknown) {
        if (error instanceof ReadOnlyQueryUnavailableError) {
          logStatusQuery({
            status: "data-unavailable",
            startedAt,
            errorCode: "READ_ONLY_QUERY_UNAVAILABLE",
          });
          return { kind: "data_unavailable" };
        }
        throw error;
      }

      if (payloadQuery.error) {
        logStatusQuery({
          status: "data-unavailable",
          startedAt,
          errorCode: payloadQuery.error.code ?? "PAYLOAD_QUERY_ERROR",
        });
        return { kind: "data_unavailable" };
      }

      resultAvailable = Boolean(payloadQuery.data);
    }

    const payload: ReviewTaskStatusPayload = {
      ok: true,
      taskId: task.id,
      status: mappedStatus,
      resultAvailable,
      updatedAt: formatDateTimeStable(task.updated_at),
      ...(task.error_message?.trim()
        ? { errorCode: task.error_message.trim() }
        : {}),
      ...(mappedStatus === "completed" && resultAvailable
        ? { resultUrl: `/history/${task.id}` }
        : {}),
    };

    logStatusQuery({
      status: "ok",
      startedAt,
      taskStatus: mappedStatus,
    });

    return { kind: "ok", payload };
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logStatusQuery({
        status: "unauthenticated",
        startedAt,
        errorCode: "UNAUTHENTICATED",
      });
      return { kind: "unauthenticated" };
    }
    if (error instanceof AuthSessionError) {
      logStatusQuery({
        status: "unauthenticated",
        startedAt,
        errorCode: "AUTH_SESSION_ERROR",
      });
      return { kind: "session_error" };
    }
    logStatusQuery({
      status: "data-unavailable",
      startedAt,
      errorCode: "UNEXPECTED_ERROR",
    });
    return { kind: "data_unavailable" };
  }
}
