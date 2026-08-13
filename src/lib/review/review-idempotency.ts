export const REVIEW_REQUEST_KEY_HEADER = "x-review-request-key" as const;

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ReviewIdempotencyTaskStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";

export type IdempotentTaskCreateResult = {
  taskId: string;
  taskCode: string;
  status: string;
  created: boolean;
};

export function isValidReviewRequestKey(value: unknown): value is string {
  return typeof value === "string" && UUID_V4_PATTERN.test(value.trim());
}

export function normalizeReviewRequestKey(value: unknown): string | null {
  if (!isValidReviewRequestKey(value)) {
    return null;
  }
  return value.trim().toLowerCase();
}

export function mapReviewTaskStatusForClient(
  status: string,
): ReviewIdempotencyTaskStatus {
  if (status === "completed") return "completed";
  if (status === "failed") return "failed";
  if (status === "draft") return "pending";
  return "processing";
}

export function logReviewIdempotency(input: {
  status: "new" | "duplicate";
  taskStatus: ReviewIdempotencyTaskStatus;
}): void {
  const line = [
    "operation=review-idempotency",
    `status=${input.status}`,
    `taskStatus=${input.taskStatus}`,
  ].join(" ");

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}

export const REVIEW_DUPLICATE_PROCESSING_MESSAGE =
  "该审查请求正在处理中，请勿重复提交。";

export const REVIEW_DUPLICATE_FAILED_MESSAGE =
  "该审查请求此前已失败，请重新审查。";
