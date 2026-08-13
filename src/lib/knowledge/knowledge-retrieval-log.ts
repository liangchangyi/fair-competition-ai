export type KnowledgeRetrievalLogStatus =
  | "success"
  | "no-results"
  | "partial-degraded"
  | "data-unavailable";

export function logKnowledgeRetrieval(input: {
  status: KnowledgeRetrievalLogStatus;
  durationMs?: number;
  branchCount?: number;
  failedBranchCount?: number;
  resultCount?: number;
  errorCode?: string;
  regionProbeStatus?: "success" | "unavailable" | "skipped";
  partialDegraded?: boolean;
}): void {
  const parts = [
    "operation=knowledge-retrieval",
    `status=${input.status}`,
  ];
  if (typeof input.durationMs === "number") {
    parts.push(`durationMs=${input.durationMs}`);
  }
  if (typeof input.branchCount === "number") {
    parts.push(`branchCount=${input.branchCount}`);
  }
  if (typeof input.failedBranchCount === "number") {
    parts.push(`failedBranchCount=${input.failedBranchCount}`);
  }
  if (typeof input.resultCount === "number") {
    parts.push(`resultCount=${input.resultCount}`);
  }
  if (input.errorCode) {
    parts.push(`errorCode=${input.errorCode}`);
  }
  if (input.regionProbeStatus) {
    parts.push(`regionProbeStatus=${input.regionProbeStatus}`);
  }
  if (typeof input.partialDegraded === "boolean") {
    parts.push(`partialDegraded=${input.partialDegraded}`);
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

export function logKnowledgeEmbeddingStats(input: {
  status: "success" | "data-unavailable";
  durationMs?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=knowledge-embedding-stats",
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
