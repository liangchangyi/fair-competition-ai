export type RegionDocumentProbeLogStatus =
  | "has-documents"
  | "no-documents"
  | "data-unavailable";

export function logRegionDocumentProbe(input: {
  status: RegionDocumentProbeLogStatus;
  durationMs?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=region-document-probe",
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
