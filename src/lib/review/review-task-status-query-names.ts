/** 审查任务状态只读查询固定名称（禁止传入 taskId 等动态标识符）。 */
export const REVIEW_TASK_STATUS_QUERY_NAMES = {
  TASK: "review-task-status-task",
  PAYLOAD: "review-task-status-payload",
} as const;

export type ReviewTaskStatusQueryName =
  (typeof REVIEW_TASK_STATUS_QUERY_NAMES)[keyof typeof REVIEW_TASK_STATUS_QUERY_NAMES];
