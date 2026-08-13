import "server-only";

/** 历史数据查询安全日志（禁止记录用户标识符与任务标识符）。 */
export function logHistoryQuery(input: {
  status: "ok" | "failed";
  durationMs: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=history-query",
    `status=${input.status}`,
    `durationMs=${input.durationMs}`,
  ];
  if (input.errorCode) {
    parts.push(`errorCode=${input.errorCode}`);
  }
  const line = parts.join(" ");

  if (input.status === "failed") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}
