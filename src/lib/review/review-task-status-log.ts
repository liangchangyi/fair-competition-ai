import type { ReviewTaskPollStatus } from "@/types/review-task-status";

export type ReviewTaskStatusLogStatus =
  | "ok"
  | "not-found"
  | "forbidden"
  | "data-unavailable"
  | "unauthenticated";

export function logReviewTaskStatusQuery(input: {
  status: ReviewTaskStatusLogStatus;
  durationMs?: number;
  taskStatus?: ReviewTaskPollStatus;
  errorCode?: string;
}): void {
  const parts = [
    "operation=review-task-status",
    `status=${input.status}`,
  ];
  if (typeof input.durationMs === "number") {
    parts.push(`durationMs=${input.durationMs}`);
  }
  if (input.taskStatus) {
    parts.push(`taskStatus=${input.taskStatus}`);
  }
  if (input.errorCode) {
    parts.push(`errorCode=${input.errorCode}`);
  }
  const line = parts.join(" ");

  if (input.status === "data-unavailable") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}
