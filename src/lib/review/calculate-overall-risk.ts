import { RISK_RULE_VERSION } from "./risk-rule-version";
import type {
  PolicyReviewItemRiskLevel,
  PolicyReviewPayload,
  PolicyReviewRiskAssessmentMeta,
  PolicyReviewRiskLevel,
} from "../../types/policy-review";

export type OverallRiskReasonCode =
  | "HAS_HIGH_RISK_ITEM"
  | "HAS_MEDIUM_RISK_ITEM"
  | "UNRESOLVED_EXCEPTION"
  | "HAS_FACTUAL_GAPS"
  | "HAS_LOW_RISK_ITEM"
  | "NO_IDENTIFIED_RISK"
  | "INSUFFICIENT_EVIDENCE";

export type OverallRiskCalculation = {
  overallRisk: PolicyReviewRiskLevel;
  reasonCode: OverallRiskReasonCode;
  counts: {
    high: number;
    medium: number;
    low: number;
  };
};

export type CalculateOverallRiskInput = {
  riskItems: ReadonlyArray<{ riskLevel: PolicyReviewItemRiskLevel }>;
  factualGaps: readonly string[];
  exceptionsToVerify: readonly string[];
  /** 检索无来源等证据不足路径 */
  insufficientEvidence?: boolean;
};

function countRiskLevels(
  riskItems: ReadonlyArray<{ riskLevel: PolicyReviewItemRiskLevel }>,
): OverallRiskCalculation["counts"] {
  let high = 0;
  let medium = 0;
  let low = 0;
  for (const item of riskItems) {
    if (item.riskLevel === "high") high += 1;
    else if (item.riskLevel === "medium") medium += 1;
    else if (item.riskLevel === "low") low += 1;
  }
  return { high, medium, low };
}

/**
 * 服务器确定性聚合总体风险等级（不采用平均分）。
 * 优先顺序：证据不足 → 高 → 中 → 待核实例外 → 事实缺口 → 仅低 → 无识别风险。
 */
export function calculateOverallRisk(
  input: CalculateOverallRiskInput,
): OverallRiskCalculation {
  const counts = countRiskLevels(input.riskItems);

  if (input.insufficientEvidence === true) {
    return {
      overallRisk: "insufficient_evidence",
      reasonCode: "INSUFFICIENT_EVIDENCE",
      counts,
    };
  }

  if (counts.high > 0) {
    return {
      overallRisk: "high",
      reasonCode: "HAS_HIGH_RISK_ITEM",
      counts,
    };
  }

  if (counts.medium > 0) {
    return {
      overallRisk: "medium",
      reasonCode: "HAS_MEDIUM_RISK_ITEM",
      counts,
    };
  }

  if (input.exceptionsToVerify.length > 0) {
    return {
      overallRisk: "medium",
      reasonCode: "UNRESOLVED_EXCEPTION",
      counts,
    };
  }

  if (input.factualGaps.length > 0) {
    return {
      overallRisk: "medium",
      reasonCode: "HAS_FACTUAL_GAPS",
      counts,
    };
  }

  if (counts.low > 0) {
    return {
      overallRisk: "low",
      reasonCode: "HAS_LOW_RISK_ITEM",
      counts,
    };
  }

  return {
    overallRisk: "low",
    reasonCode: "NO_IDENTIFIED_RISK",
    counts,
  };
}

/** 用服务器计算结果覆盖模型 overallRisk */
export function applyCalculatedOverallRisk(
  answer: PolicyReviewPayload,
  options?: { insufficientEvidence?: boolean },
): {
  answer: PolicyReviewPayload;
  calculation: OverallRiskCalculation;
  modelRisk: PolicyReviewRiskLevel;
} {
  const modelRisk = answer.overallRisk;
  const calculation = calculateOverallRisk({
    riskItems: answer.riskItems,
    factualGaps: answer.factualGaps,
    exceptionsToVerify: answer.exceptionsToVerify,
    insufficientEvidence: options?.insufficientEvidence === true,
  });

  const riskAssessmentMeta: PolicyReviewRiskAssessmentMeta = {
    ruleVersion: RISK_RULE_VERSION,
    reasonCode: calculation.reasonCode,
    counts: calculation.counts,
  };

  // 丢弃模型可能附带的 riskAssessmentMeta，仅保留服务器生成值
  const rest: PolicyReviewPayload = { ...answer };
  delete rest.riskAssessmentMeta;

  return {
    modelRisk,
    calculation,
    answer: {
      ...rest,
      overallRisk: calculation.overallRisk,
      riskAssessmentMeta,
    },
  };
}

/** 开发环境诊断：模型值与服务器值是否一致 */
export function logOverallRiskAggregation(input: {
  modelRisk: PolicyReviewRiskLevel;
  calculation: OverallRiskCalculation;
}): void {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  const matched = input.modelRisk === input.calculation.overallRisk;
  const message = [
    "operation=review-risk-aggregation",
    `modelRisk=${input.modelRisk}`,
    `calculatedRisk=${input.calculation.overallRisk}`,
    `matched=${matched}`,
    `reasonCode=${input.calculation.reasonCode}`,
  ].join(" ");

  console.debug(message);
}
