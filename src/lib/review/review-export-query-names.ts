/** 审查报告导出只读查询固定名称（禁止传入 taskId 等动态标识符）。 */
export const REVIEW_EXPORT_QUERY_NAMES = {
  TASK: "review-export-task",
  PAYLOAD: "review-export-payload",
  HUMAN_REVIEW_EVENTS: "review-export-human-review-events",
} as const;

export type ReviewExportQueryName =
  (typeof REVIEW_EXPORT_QUERY_NAMES)[keyof typeof REVIEW_EXPORT_QUERY_NAMES];

export const REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE =
  "导出数据服务暂时不可用，请稍后重试。";

export const REVIEW_EXPORT_NOT_READY_MESSAGE =
  "审查结果尚未生成，暂时无法导出。";

export const REVIEW_EXPORT_RESULT_INCOMPLETE_MESSAGE =
  "审查结果正在完成保存，请稍后重试导出。";
