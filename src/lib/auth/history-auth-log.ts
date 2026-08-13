import "server-only";

/** 历史页面与根布局认证安全日志（禁止记录用户标识符）。 */
export function logHistoryAuth(input: {
  status: "ok" | "unauthenticated" | "retry" | "failed";
  method: "getClaims";
  durationMs: number;
}): void {
  const line = [
    "operation=history-auth",
    `method=${input.method}`,
    `status=${input.status}`,
    `durationMs=${input.durationMs}`,
  ].join(" ");

  if (input.status === "failed") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}
