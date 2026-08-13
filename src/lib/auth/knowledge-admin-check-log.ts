export type KnowledgeAdminCheckLogStatus =
  | "admin"
  | "not-admin"
  | "unavailable"
  | "unauthenticated";

export function logKnowledgeAdminCheck(input: {
  status: KnowledgeAdminCheckLogStatus;
  durationMs?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=knowledge-admin-check",
    `status=${input.status}`,
  ];
  if (typeof input.durationMs === "number") {
    parts.push(`durationMs=${input.durationMs}`);
  }
  if (input.errorCode) {
    parts.push(`errorCode=${input.errorCode}`);
  }
  const line = parts.join(" ");

  if (input.status === "unavailable") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}
