import type { OverallRiskReasonCode } from "@/lib/review/calculate-overall-risk";
import type {
  PolicyReviewPayload,
  PolicyReviewRiskAssessmentMeta,
  PolicyReviewRiskLevel,
} from "@/types/policy-review";
import { POLICY_REVIEW_RISK_LABELS } from "@/types/policy-review";
import { RISK_RULE_VERSION } from "@/lib/review/risk-rule-version";

/** AI初步风险提示专用免责声明（与审查结果总免责声明语义区分，避免重复堆叠） */
export const RISK_ASSESSMENT_DISCLAIMER =
  "该提示仅用于确定人工复核优先级，不构成正式的公平竞争审查结论或法律意见。";

export const LEGACY_RISK_ASSESSMENT_NOTICE =
  "该记录生成于风险判断依据功能上线前，暂无完整规则说明。";

const REASON_EXPLANATIONS: Record<OverallRiskReasonCode, string> = {
  HAS_HIGH_RISK_ITEM:
    "发现至少一项高风险事项，因此总体提示为高风险。",
  HAS_MEDIUM_RISK_ITEM:
    "未发现高风险事项，但发现至少一项中风险事项，因此总体提示为中风险。",
  UNRESOLVED_EXCEPTION:
    "存在尚未核实的例外适用条件，因此总体提示至少为中风险。",
  HAS_FACTUAL_GAPS:
    "存在可能影响审查判断的事实缺口，因此总体提示至少为中风险。",
  HAS_LOW_RISK_ITEM:
    "未发现高风险或中风险事项，但仍发现需要关注的低风险事项。",
  NO_IDENTIFIED_RISK:
    "当前文本中未识别到具体风险事项，但仍需由人工结合完整事实和适用依据复核。",
  INSUFFICIENT_EVIDENCE:
    "现有政策文本或规范依据不足，暂时无法形成可靠的风险提示。",
};

const LOW_RISK_SITUATION_LABELS: Partial<
  Record<OverallRiskReasonCode, string>
> = {
  HAS_LOW_RISK_ITEM: "发现需要关注的低风险事项。",
  NO_IDENTIFIED_RISK: "当前文本中未识别到具体风险事项。",
};

export type RiskAssessmentBasisView = {
  currentPrompt: string;
  reasonExplanation: string | null;
  riskCountsLine: string | null;
  verificationLine: string | null;
  ruleVersion: string | null;
  isLegacy: boolean;
  countsConsistent: boolean;
};

/**
 * 根据服务器 reasonCode 生成固定中文解释（不由模型生成）。
 */
export function explainOverallRisk(input: {
  overallRisk: PolicyReviewRiskLevel;
  reasonCode: OverallRiskReasonCode;
}): string {
  return REASON_EXPLANATIONS[input.reasonCode];
}

/**
 * 展示用标签：区分「存在低风险事项」与「未识别到具体风险」。
 * 无 reasonCode 的旧记录回退为枚举标签。
 */
export function getOverallRiskDisplayLabel(input: {
  overallRisk: PolicyReviewRiskLevel;
  reasonCode?: OverallRiskReasonCode | null;
}): string {
  if (input.overallRisk === "low" && input.reasonCode) {
    const situation = LOW_RISK_SITUATION_LABELS[input.reasonCode];
    if (situation) {
      return situation;
    }
  }
  return POLICY_REVIEW_RISK_LABELS[input.overallRisk];
}

function countRiskItemsFromAnswer(answer: PolicyReviewPayload): {
  high: number;
  medium: number;
  low: number;
} {
  let high = 0;
  let medium = 0;
  let low = 0;
  for (const item of answer.riskItems) {
    if (item.riskLevel === "high") high += 1;
    else if (item.riskLevel === "medium") medium += 1;
    else if (item.riskLevel === "low") low += 1;
  }
  return { high, medium, low };
}

export function verifyRiskAssessmentCounts(
  answer: PolicyReviewPayload,
): boolean {
  const meta = answer.riskAssessmentMeta;
  if (!meta) {
    return true;
  }
  const actual = countRiskItemsFromAnswer(answer);
  return (
    actual.high === meta.counts.high &&
    actual.medium === meta.counts.medium &&
    actual.low === meta.counts.low
  );
}

function logRiskAssessmentCountMismatch(): void {
  if (process.env.NODE_ENV === "development") {
    console.warn(
      "operation=risk-assessment-display status=count-mismatch",
    );
  }
}

function formatRiskCountsLine(meta: PolicyReviewRiskAssessmentMeta): string {
  return `高风险${meta.counts.high}项，中风险${meta.counts.medium}项，低风险${meta.counts.low}项。`;
}

function formatVerificationLine(answer: PolicyReviewPayload): string {
  const factualGapCount = answer.factualGaps.length;
  const exceptionToVerifyCount = answer.exceptionsToVerify.length;
  return `待补充事实${factualGapCount}项，待核实例外${exceptionToVerifyCount}项。`;
}

/**
 * 统一构建「查看判断依据」展示内容（新结果、历史详情、审查结果页共用）。
 */
export function buildRiskAssessmentBasisView(
  answer: PolicyReviewPayload,
): RiskAssessmentBasisView {
  const meta = answer.riskAssessmentMeta;
  const currentPrompt = getOverallRiskDisplayLabel({
    overallRisk: answer.overallRisk,
    reasonCode: meta?.reasonCode,
  });

  if (!meta) {
    return {
      currentPrompt,
      reasonExplanation: null,
      riskCountsLine: null,
      verificationLine: null,
      ruleVersion: null,
      isLegacy: true,
      countsConsistent: true,
    };
  }

  const countsConsistent = verifyRiskAssessmentCounts(answer);
  if (!countsConsistent) {
    logRiskAssessmentCountMismatch();
  }

  return {
    currentPrompt,
    reasonExplanation: explainOverallRisk({
      overallRisk: answer.overallRisk,
      reasonCode: meta.reasonCode,
    }),
    riskCountsLine: formatRiskCountsLine(meta),
    verificationLine: formatVerificationLine(answer),
    ruleVersion: meta.ruleVersion,
    isLegacy: false,
    countsConsistent,
  };
}

export function getLowRiskSituationLabel(
  reasonCode: OverallRiskReasonCode | null | undefined,
): string | null {
  if (!reasonCode) return null;
  return LOW_RISK_SITUATION_LABELS[reasonCode] ?? null;
}

export { RISK_RULE_VERSION };
