/** Dashboard 只读查询固定名称（禁止传入 taskId 等动态标识符）。 */
export const DASHBOARD_QUERY_NAMES = {
  TOTAL_COUNT: "dashboard-total-count",
  PENDING_COUNT: "dashboard-pending-count",
  NEEDS_REVISION_COUNT: "dashboard-needs-revision-count",
  HIGH_RISK_COUNT: "dashboard-high-risk-count",
  RECENT_SEVEN_DAYS_COUNT: "dashboard-recent-seven-days-count",
  TODO_JOIN: "dashboard-todo-join",
  TODO_PAYLOADS_FALLBACK: "dashboard-todo-payloads-fallback",
  TODO_TASKS_FALLBACK: "dashboard-todo-tasks-fallback",
} as const;

export type DashboardQueryName =
  (typeof DASHBOARD_QUERY_NAMES)[keyof typeof DASHBOARD_QUERY_NAMES];

export const DASHBOARD_SUMMARY_UNAVAILABLE_MESSAGE =
  "首页数据暂时无法加载，请稍后重试。";
