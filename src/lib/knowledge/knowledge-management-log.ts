export type KnowledgeManagementDataLogStatus =
  | "success"
  | "partial-failure"
  | "data-unavailable"
  | "unauthenticated";

export function logKnowledgeManagementData(input: {
  status: KnowledgeManagementDataLogStatus;
  durationMs?: number;
  failedSectionCount?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=knowledge-management-data",
    `status=${input.status}`,
  ];
  if (typeof input.durationMs === "number") {
    parts.push(`durationMs=${input.durationMs}`);
  }
  if (typeof input.failedSectionCount === "number") {
    parts.push(`failedSectionCount=${input.failedSectionCount}`);
  }
  if (input.errorCode) {
    parts.push(`errorCode=${input.errorCode}`);
  }
  const line = parts.join(" ");

  if (
    input.status === "data-unavailable" ||
    input.status === "partial-failure"
  ) {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}

export function logKnowledgeChunkStats(input: {
  status: "success" | "data-unavailable";
  durationMs?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=knowledge-chunk-stats",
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
