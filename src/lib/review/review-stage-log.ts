import type { PolicyReviewErrorCode } from "@/types/policy-review";

export type PolicyReviewStage =
  | "embedding"
  | "retrieval"
  | "model"
  | "validation"
  | "save";

export function logPolicyReviewStageFailure(input: {
  stage: PolicyReviewStage;
  errorCode: PolicyReviewErrorCode | string;
  durationMs?: number;
}): void {
  const parts = [
    "operation=policy-review",
    `stage=${input.stage}`,
    "status=failed",
    `errorCode=${input.errorCode}`,
  ];
  if (input.durationMs !== undefined) {
    parts.push(`durationMs=${input.durationMs}`);
  }
  console.warn(parts.join(" "));
}
