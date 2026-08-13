/** 历史只读查询固定名称（禁止传入动态 ID）。 */
export const HISTORY_READ_QUERY_NAME = {
  LIST_TASKS_STATS: "history-list-stats",
  LIST_PAYLOAD_FILTER: "history-list-payload-filter",
  LIST_TASKS: "history-list-tasks",
  LIST_RESULTS: "history-list-results",
  LIST_PAYLOADS: "history-list-payloads",
  DETAIL_TASK: "history-detail-task",
  DETAIL_RESULTS: "history-detail-results",
  DETAIL_PAYLOAD: "history-detail-payload",
  DETAIL_EVENTS: "history-detail-events",
} as const;

export type HistoryReadQueryName =
  (typeof HISTORY_READ_QUERY_NAME)[keyof typeof HISTORY_READ_QUERY_NAME];
