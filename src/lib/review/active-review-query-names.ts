/** 当前活动审查任务只读查询固定名称（禁止传入 taskId 等动态标识符）。 */
export const ACTIVE_REVIEW_QUERY_NAMES = {
  TASK: "active-review-task",
} as const;

export type ActiveReviewQueryName =
  (typeof ACTIVE_REVIEW_QUERY_NAMES)[keyof typeof ACTIVE_REVIEW_QUERY_NAMES];

export const ACTIVE_REVIEW_DATA_UNAVAILABLE_MESSAGE =
  "暂时无法恢复当前审查任务，请稍后重试。";

export const ACTIVE_REVIEW_DATA_UNAVAILABLE_CODE =
  "ACTIVE_REVIEW_DATA_UNAVAILABLE" as const;
