import {
  buildSegmentMap,
  segmentPolicyText,
} from "./segment-policy-text";
import {
  validateReviewConsistency,
  type ReviewConsistencyResult,
  type ValidateReviewConsistencyInput,
} from "./validate-review-consistency";
import type {
  PolicyReviewPayload,
  PolicyReviewSource,
} from "../../types/policy-review";

export const REVIEW_CONSISTENCY_VALIDATION_FAILED_CODE =
  "REVIEW_CONSISTENCY_VALIDATION_FAILED" as const;

export const REVIEW_CONSISTENCY_VALIDATION_FAILED_MESSAGE =
  "审查结果未通过内部一致性校验，请重新生成。";

export function logReviewConsistencyGate(
  result: ReviewConsistencyResult,
): void {
  if (result.valid) {
    if (process.env.NODE_ENV === "development") {
      console.debug(
        "operation=review-consistency-gate status=passed errorCount=0",
      );
    }
    return;
  }

  const codes = [...new Set(result.errors.map((error) => error.code))].join(",");
  console.warn(
    [
      "operation=review-consistency-gate",
      "status=failed",
      `errorCount=${result.errors.length}`,
      `errorCodes=${codes}`,
    ].join(" "),
  );
}

export function buildReviewConsistencyInput(input: {
  answer: PolicyReviewPayload;
  policyText: string;
  sources: readonly PolicyReviewSource[];
  insufficientEvidence?: boolean;
}): ValidateReviewConsistencyInput {
  const segments = segmentPolicyText(input.policyText);
  const segmentMap = buildSegmentMap(segments);
  const validSegmentIds = new Set(segments.map((segment) => segment.segmentId));
  const validSourceIds = new Set(input.sources.map((source) => source.sourceId));

  return {
    answer: input.answer,
    validSegmentIds,
    segmentMap,
    validSourceIds,
    insufficientEvidence: input.insufficientEvidence,
  };
}

/** 保存前一致性门禁：纯确定性，无数据库/模型调用 */
export function runReviewConsistencyGate(input: {
  answer: PolicyReviewPayload;
  policyText: string;
  sources: readonly PolicyReviewSource[];
  insufficientEvidence?: boolean;
}): ReviewConsistencyResult {
  const result = validateReviewConsistency(buildReviewConsistencyInput(input));
  logReviewConsistencyGate(result);
  return result;
}

export type ReviewSaveGateSimulation = {
  completeCalled: boolean;
  failCode: string | null;
};

/** 供脚本验证：一致性失败时不应调用 complete_review_task */
export function simulateReviewSaveGate(
  consistency: ReviewConsistencyResult,
): ReviewSaveGateSimulation {
  if (!consistency.valid) {
    return {
      completeCalled: false,
      failCode: REVIEW_CONSISTENCY_VALIDATION_FAILED_CODE,
    };
  }
  return { completeCalled: true, failCode: null };
}
