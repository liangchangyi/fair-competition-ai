export type ReviewExportLoadLogStatus =
  | "ok"
  | "not-found"
  | "not-ready"
  | "incomplete"
  | "data-unavailable"
  | "unauthenticated";

export function logReviewExportLoad(input: {
  status: ReviewExportLoadLogStatus;
  durationMs?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=review-export-load",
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
