import type { ReviewIdempotencyTaskStatus } from "@/lib/review/review-idempotency";

export const REVIEW_TASK_ALREADY_RUNNING_MESSAGE =
  "已有一项初步审查正在进行，请等待完成后再发起新的审查。";

export const REVIEW_TASK_SUPERSEDED_MESSAGE =
  "该审查任务已被较新的审查请求替代。";

export type ReviewConcurrencyGuardStatus =
  | "created"
  | "existing-active"
  | "unique-conflict";

export function logReviewConcurrencyGuard(input: {
  status: ReviewConcurrencyGuardStatus;
  activeStatus?: Extract<ReviewIdempotencyTaskStatus, "pending" | "processing">;
}): void {
  const parts = [
    "operation=review-concurrency-guard",
    `status=${input.status}`,
  ];
  if (input.activeStatus) {
    parts.push(`activeStatus=${input.activeStatus}`);
  }
  console.log(parts.join(" "));
}

export function mapDbStatusToConcurrencyActiveStatus(
  status: string,
): Extract<ReviewIdempotencyTaskStatus, "pending" | "processing"> | null {
  if (status === "draft") return "pending";
  if (status === "processing") return "processing";
  return null;
}
