export type DashboardSummaryLogStatus =
  | "ok"
  | "data-unavailable"
  | "unauthenticated";

export function logDashboardSummary(input: {
  status: DashboardSummaryLogStatus;
  durationMs?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=dashboard-summary",
    `status=${input.status}`,
  ];
  if (typeof input.durationMs === "number") {
    parts.push(`durationMs=${input.durationMs}`);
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
