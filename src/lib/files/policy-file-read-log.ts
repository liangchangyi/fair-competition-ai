import type { PolicyFileQueryName } from "@/lib/files/policy-file-query-names";

export type PolicyFileReadLogStatus =
  | "success"
  | "not-found"
  | "data-unavailable"
  | "unauthenticated";

export function logPolicyFileRead(input: {
  queryName: PolicyFileQueryName;
  status: PolicyFileReadLogStatus;
  durationMs?: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=policy-file-read",
    `queryName=${input.queryName}`,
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
