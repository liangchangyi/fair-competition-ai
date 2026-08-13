/** 历史只读查询固定名称（禁止传入 taskId 等动态标识符）。 */
export const HISTORY_READ_QUERY_NAMES = {
  LIST_TASK_STATS: "history-list-task-stats",
  LIST_PAYLOAD_FILTER: "history-list-payload-filter",
  LIST_TASKS: "history-list-tasks",
  LIST_RESULTS: "history-list-results",
  LIST_PAYLOADS: "history-list-payloads",
  DETAIL_TASK: "history-detail-task",
  DETAIL_RESULTS: "history-detail-results",
  DETAIL_PAYLOAD: "history-detail-payload",
  DETAIL_HUMAN_REVIEW_EVENTS: "history-detail-human-review-events",
} as const;

export type HistoryReadQueryName =
  (typeof HISTORY_READ_QUERY_NAMES)[keyof typeof HISTORY_READ_QUERY_NAMES];
