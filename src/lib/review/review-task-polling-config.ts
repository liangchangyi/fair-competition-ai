export const REVIEW_TASK_POLL_BASE_INTERVAL_MS = 4_000;
export const REVIEW_TASK_POLL_MAX_INTERVAL_MS = 12_000;

export function nextReviewTaskPollIntervalMs(
  consecutiveFailures: number,
): number {
  if (consecutiveFailures <= 0) {
    return REVIEW_TASK_POLL_BASE_INTERVAL_MS;
  }
  if (consecutiveFailures === 1) {
    return 8_000;
  }
  return REVIEW_TASK_POLL_MAX_INTERVAL_MS;
}

export function isTerminalReviewTaskStatus(
  status: string,
): status is "completed" | "failed" {
  return status === "completed" || status === "failed";
}

export function isActiveReviewTaskStatus(
  status: string,
): status is "draft" | "processing" {
  return status === "draft" || status === "processing";
}

export function activeReviewTaskStatusMessage(status: "draft" | "processing"): string {
  if (status === "draft") {
    return "审查任务已创建，正在准备处理……";
  }
  return "正在进行初步审查，请勿重复提交。";
}
