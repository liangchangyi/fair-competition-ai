import type { PolicyReviewGenerationMeta, PolicyReviewPayload } from "@/types/policy-review";
import { RISK_RULE_VERSION } from "@/lib/review/risk-rule-version";

export const REVIEW_GENERATION_META_INVALID_CODE =
  "REVIEW_GENERATION_META_INVALID" as const;

export const REVIEW_GENERATION_META_INVALID_MESSAGE =
  "审查结果版本信息校验失败，请重新生成。";

export type ReviewGenerationMetaValidationResult = {
  valid: boolean;
  errors: string[];
};

function isValidIsoDate(value: string): boolean {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed);
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function validateMetaFields(
  meta: PolicyReviewGenerationMeta,
  answer: PolicyReviewPayload,
): string[] {
  const errors: string[] = [];

  if (!meta.resultSchemaVersion?.trim()) {
    errors.push("resultSchemaVersion 不能为空");
  }
  if (!meta.promptVersion?.trim()) {
    errors.push("promptVersion 不能为空");
  }
  if (!meta.retrievalVersion?.trim()) {
    errors.push("retrievalVersion 不能为空");
  }
  if (!meta.riskRuleVersion?.trim()) {
    errors.push("riskRuleVersion 不能为空");
  }
  if (!meta.model.provider?.trim()) {
    errors.push("model.provider 不能为空");
  }
  if (!meta.model.name?.trim()) {
    errors.push("model.name 不能为空");
  }
  if (!meta.embedding.provider?.trim()) {
    errors.push("embedding.provider 不能为空");
  }
  if (!meta.embedding.name?.trim()) {
    errors.push("embedding.name 不能为空");
  }
  if (!isPositiveInteger(meta.retrieval.topK)) {
    errors.push("retrieval.topK 必须为正整数");
  }
  if (!isNonNegativeInteger(meta.retrieval.sourceCount)) {
    errors.push("retrieval.sourceCount 必须为非负整数");
  }
  if (!isNonNegativeInteger(meta.retrieval.citedSourceCount)) {
    errors.push("retrieval.citedSourceCount 必须为非负整数");
  }
  if (meta.retrieval.citedSourceCount > meta.retrieval.sourceCount) {
    errors.push("citedSourceCount 不得大于 sourceCount");
  }
  if (!meta.generatedAt?.trim() || !isValidIsoDate(meta.generatedAt)) {
    errors.push("generatedAt 必须为有效 ISO 日期");
  }

  const riskRuleVersion = answer.riskAssessmentMeta?.ruleVersion;
  if (riskRuleVersion && meta.riskRuleVersion !== riskRuleVersion) {
    errors.push("riskRuleVersion 必须与 riskAssessmentMeta.ruleVersion 一致");
  }
  if (meta.riskRuleVersion !== RISK_RULE_VERSION) {
    errors.push("riskRuleVersion 必须等于当前系统规则版本");
  }

  return errors;
}

export function validateReviewGenerationMeta(
  answer: PolicyReviewPayload,
): ReviewGenerationMetaValidationResult {
  const meta = answer.reviewGenerationMeta;
  if (!meta) {
    return {
      valid: false,
      errors: ["新结果缺少 reviewGenerationMeta"],
    };
  }

  const errors = validateMetaFields(meta, answer);
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function logReviewGenerationMetaValidation(
  result: ReviewGenerationMetaValidationResult,
  meta?: PolicyReviewGenerationMeta,
): void {
  if (result.valid && meta) {
    if (process.env.NODE_ENV === "development") {
      console.debug(
        [
          "operation=review-generation-meta",
          "status=passed",
          `resultSchemaVersion=${meta.resultSchemaVersion}`,
          `promptVersion=${meta.promptVersion}`,
          `retrievalVersion=${meta.retrievalVersion}`,
          `riskRuleVersion=${meta.riskRuleVersion}`,
        ].join(" "),
      );
    }
    return;
  }

  console.warn(
    [
      "operation=review-generation-meta",
      "status=failed",
      ...(meta
        ? [
            `resultSchemaVersion=${meta.resultSchemaVersion}`,
            `promptVersion=${meta.promptVersion}`,
            `retrievalVersion=${meta.retrievalVersion}`,
            `riskRuleVersion=${meta.riskRuleVersion}`,
          ]
        : []),
    ].join(" "),
  );
}

export type ReviewGenerationMetaSaveGateSimulation = {
  completeCalled: boolean;
  failCode: string | null;
};

/** 供脚本验证：元数据校验失败时不应调用 complete_review_task */
export function simulateReviewGenerationMetaSaveGate(
  validation: ReviewGenerationMetaValidationResult,
): ReviewGenerationMetaSaveGateSimulation {
  if (!validation.valid) {
    return {
      completeCalled: false,
      failCode: REVIEW_GENERATION_META_INVALID_CODE,
    };
  }
  return { completeCalled: true, failCode: null };
}
