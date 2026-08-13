import type {
  ReviewTaskStatusPayload,
  ReviewTaskStatusResponse,
} from "@/types/review-task-status";

export const REVIEW_TASK_STATUS_POLL_RETRY_NOTICE =
  "暂时无法获取任务状态，系统将继续重试。";

export const REVIEW_TASK_STATUS_AUTH_NOTICE =
  "登录会话已失效，请重新登录后继续查看任务状态。";

export const REVIEW_TASK_STATUS_ACCESS_NOTICE =
  "无法访问该审查任务，请返回审查记录查看。";

export type ReviewTaskStatusPollAction =
  | { kind: "stop_auth"; authNotice: string }
  | { kind: "stop_access"; authNotice: string }
  | { kind: "continue_retry"; pollRetryNotice: string }
  | { kind: "success"; payload: ReviewTaskStatusPayload };

export function mapReviewTaskStatusPollResponse(input: {
  httpStatus: number;
  payload: ReviewTaskStatusResponse;
}): ReviewTaskStatusPollAction {
  if (input.httpStatus === 401) {
    return {
      kind: "stop_auth",
      authNotice: REVIEW_TASK_STATUS_AUTH_NOTICE,
    };
  }

  if (
    input.httpStatus === 503 &&
    !input.payload.ok &&
    input.payload.code === "REVIEW_STATUS_DATA_UNAVAILABLE"
  ) {
    return {
      kind: "continue_retry",
      pollRetryNotice: REVIEW_TASK_STATUS_POLL_RETRY_NOTICE,
    };
  }

  if (
    input.httpStatus === 403 ||
    input.httpStatus === 404 ||
    (!input.payload.ok &&
      input.payload.code === "REVIEW_TASK_STATUS_NOT_FOUND")
  ) {
    return {
      kind: "stop_access",
      authNotice: REVIEW_TASK_STATUS_ACCESS_NOTICE,
    };
  }

  if (input.payload.ok) {
    return { kind: "success", payload: input.payload };
  }

  return {
    kind: "continue_retry",
    pollRetryNotice: REVIEW_TASK_STATUS_POLL_RETRY_NOTICE,
  };
}
