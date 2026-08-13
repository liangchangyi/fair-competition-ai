import {
  calculateOverallRisk,
  type OverallRiskReasonCode,
} from "./calculate-overall-risk";
import {
  EXCERPT_TRUNCATION_MARK,
  type PolicyTextSegment,
  resolvePolicySegmentExcerpt,
} from "./segment-policy-text";
import type {
  PolicyReviewPayload,
  PolicyReviewRiskLevel,
} from "../../types/policy-review";

export type ReviewConsistencyError = {
  code: string;
  path: string;
  message: string;
};

export type ReviewConsistencyResult = {
  valid: boolean;
  errors: ReviewConsistencyError[];
};

export type ValidateReviewConsistencyInput = {
  answer: PolicyReviewPayload;
  validSegmentIds: ReadonlySet<string>;
  segmentMap: ReadonlyMap<string, PolicyTextSegment>;
  validSourceIds: ReadonlySet<string>;
  /**
   * 证据不足路径（检索无来源）。
   * 未提供时：若 meta.reasonCode 为 INSUFFICIENT_EVIDENCE 或 overallRisk 为 insufficient_evidence，则按证据不足重算。
   */
  insufficientEvidence?: boolean;
};

const ALLOWED_REASON_CODES = new Set<OverallRiskReasonCode>([
  "HAS_HIGH_RISK_ITEM",
  "HAS_MEDIUM_RISK_ITEM",
  "UNRESOLVED_EXCEPTION",
  "HAS_FACTUAL_GAPS",
  "HAS_LOW_RISK_ITEM",
  "NO_IDENTIFIED_RISK",
  "INSUFFICIENT_EVIDENCE",
]);

const RISK_RANK: Record<PolicyReviewRiskLevel, number> = {
  insufficient_evidence: 0,
  low: 1,
  medium: 2,
  high: 3,
};

function stripExcerptMark(excerpt: string): string {
  return excerpt.endsWith(EXCERPT_TRUNCATION_MARK)
    ? excerpt.slice(0, -EXCERPT_TRUNCATION_MARK.length)
    : excerpt;
}

function isSourceLikeId(id: string): boolean {
  return /^S\d+$/i.test(id.trim());
}

function isPolicyLikeId(id: string): boolean {
  return /^P\d+$/i.test(id.trim());
}

function pushError(
  errors: ReviewConsistencyError[],
  code: string,
  path: string,
  message: string,
): void {
  errors.push({ code, path, message });
}

function resolveInsufficientFlag(
  answer: PolicyReviewPayload,
  explicit?: boolean,
): boolean {
  if (explicit === true) return true;
  if (answer.overallRisk === "insufficient_evidence") return true;
  if (answer.riskAssessmentMeta?.reasonCode === "INSUFFICIENT_EVIDENCE") {
    return true;
  }
  return false;
}

function excerptBelongsToSegments(input: {
  excerpt: string;
  segmentIds: string[];
  segmentMap: ReadonlyMap<string, PolicyTextSegment>;
}): boolean {
  const body = stripExcerptMark(input.excerpt).trim();
  if (!body) return false;

  const segments: PolicyTextSegment[] = [];
  for (const id of input.segmentIds) {
    const segment = input.segmentMap.get(id);
    if (!segment) return false;
    segments.push(segment);
  }
  const joined = segments.map((segment) => segment.text).join("\n");
  if (joined.includes(body)) return true;

  try {
    const resolved = resolvePolicySegmentExcerpt({
      segmentIds: input.segmentIds,
      segmentMap: input.segmentMap,
    });
    return resolved.excerpt === input.excerpt;
  } catch {
    return false;
  }
}

/**
 * 审查结果结构与逻辑一致性检查（纯确定性，无外部依赖）。
 * 无 riskAssessmentMeta 的旧结果进入兼容模式：跳过依赖聚合元数据的规则。
 */
export function validateReviewConsistency(
  input: ValidateReviewConsistencyInput,
): ReviewConsistencyResult {
  const errors: ReviewConsistencyError[] = [];
  const { answer, validSegmentIds, segmentMap, validSourceIds } = input;
  const legacyMode = answer.riskAssessmentMeta == null;
  const insufficientEvidence = resolveInsufficientFlag(
    answer,
    input.insufficientEvidence,
  );

  const recalculated = calculateOverallRisk({
    riskItems: answer.riskItems,
    factualGaps: answer.factualGaps,
    exceptionsToVerify: answer.exceptionsToVerify,
    insufficientEvidence,
  });

  const insufficientEvidenceResult =
    insufficientEvidence ||
    answer.overallRisk === "insufficient_evidence" ||
    recalculated.overallRisk === "insufficient_evidence" ||
    answer.riskAssessmentMeta?.reasonCode === "INSUFFICIENT_EVIDENCE" ||
    recalculated.reasonCode === "INSUFFICIENT_EVIDENCE";

  // —— 政策段落 / 摘录 / 引用（新旧结果均检查）——
  answer.riskItems.forEach((item, index) => {
    const basePath = `riskItems[${index}]`;
    const segmentIds = item.policySegmentIds ?? [];

    if (segmentIds.length === 0) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_POLICY_SEGMENT_INVALID",
        `${basePath}.policySegmentIds`,
        "风险事项缺少有效政策段落编号",
      );
    } else {
      const seen = new Set<string>();
      for (const id of segmentIds) {
        if (isSourceLikeId(id)) {
          pushError(
            errors,
            "REVIEW_CONSISTENCY_POLICY_SEGMENT_INVALID",
            `${basePath}.policySegmentIds`,
            "不得将规范来源编号写入policySegmentIds",
          );
          break;
        }
        if (!isPolicyLikeId(id) || !validSegmentIds.has(id)) {
          pushError(
            errors,
            "REVIEW_CONSISTENCY_POLICY_SEGMENT_INVALID",
            `${basePath}.policySegmentIds`,
            "政策段落编号无效或不存在",
          );
          break;
        }
        if (seen.has(id)) {
          pushError(
            errors,
            "REVIEW_CONSISTENCY_POLICY_SEGMENT_INVALID",
            `${basePath}.policySegmentIds`,
            "政策段落编号重复",
          );
          break;
        }
        seen.add(id);
      }
    }

    const excerpt = item.policyExcerpt?.trim() ?? "";
    if (!excerpt) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_EXCERPT_INVALID",
        `${basePath}.policyExcerpt`,
        "政策原文摘录不能为空",
      );
    } else if (
      segmentIds.length > 0 &&
      segmentIds.every((id) => validSegmentIds.has(id)) &&
      !excerptBelongsToSegments({
        excerpt,
        segmentIds,
        segmentMap,
      })
    ) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_EXCERPT_INVALID",
        `${basePath}.policyExcerpt`,
        "政策原文摘录与对应段落不一致",
      );
    }

    const citations = item.citationIds ?? [];
    if (citations.length === 0) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_CITATION_INVALID",
        `${basePath}.citationIds`,
        "风险事项缺少有效规范来源引用",
      );
    } else {
      const seen = new Set<string>();
      for (const id of citations) {
        if (isPolicyLikeId(id)) {
          pushError(
            errors,
            "REVIEW_CONSISTENCY_CITATION_INVALID",
            `${basePath}.citationIds`,
            "不得将政策段落编号写入citationIds",
          );
          break;
        }
        if (!isSourceLikeId(id) || !validSourceIds.has(id)) {
          pushError(
            errors,
            "REVIEW_CONSISTENCY_CITATION_INVALID",
            `${basePath}.citationIds`,
            "规范来源编号无效或不存在",
          );
          break;
        }
        if (seen.has(id)) {
          pushError(
            errors,
            "REVIEW_CONSISTENCY_CITATION_INVALID",
            `${basePath}.citationIds`,
            "规范来源编号重复",
          );
          break;
        }
        seen.add(id);
      }
    }
  });

  // —— 依赖聚合元数据的规则（旧结果兼容跳过）——
  if (legacyMode) {
    return { valid: errors.length === 0, errors };
  }

  const meta = answer.riskAssessmentMeta!;

  if (!meta.ruleVersion?.trim()) {
    pushError(
      errors,
      "REVIEW_CONSISTENCY_REASON_CODE_INVALID",
      "riskAssessmentMeta.ruleVersion",
      "规则版本不能为空",
    );
  }

  if (!ALLOWED_REASON_CODES.has(meta.reasonCode)) {
    pushError(
      errors,
      "REVIEW_CONSISTENCY_REASON_CODE_INVALID",
      "riskAssessmentMeta.reasonCode",
      "reasonCode不在允许枚举内",
    );
  } else if (meta.reasonCode !== recalculated.reasonCode) {
    pushError(
      errors,
      "REVIEW_CONSISTENCY_REASON_CODE_MISMATCH",
      "riskAssessmentMeta.reasonCode",
      "reasonCode与服务器重算结果不一致",
    );
  }

  if (
    meta.counts.high !== recalculated.counts.high ||
    meta.counts.medium !== recalculated.counts.medium ||
    meta.counts.low !== recalculated.counts.low
  ) {
    pushError(
      errors,
      "REVIEW_CONSISTENCY_RISK_COUNT_MISMATCH",
      "riskAssessmentMeta.counts",
      "风险事项数量与riskAssessmentMeta.counts不一致",
    );
  }

  if (answer.overallRisk !== recalculated.overallRisk) {
    pushError(
      errors,
      "REVIEW_CONSISTENCY_OVERALL_RISK_MISMATCH",
      "overallRisk",
      "总体风险与服务器重算结果不一致",
    );
  }

  if (meta.reasonCode === "NO_IDENTIFIED_RISK") {
    const hasItems = answer.riskItems.length > 0;
    const hasGaps = answer.factualGaps.length > 0;
    const hasExceptions = answer.exceptionsToVerify.length > 0;
    const wrongOverall = answer.overallRisk !== recalculated.overallRisk;
    if (
      hasItems ||
      hasGaps ||
      hasExceptions ||
      wrongOverall ||
      recalculated.reasonCode !== "NO_IDENTIFIED_RISK"
    ) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_NO_RISK_CONTRADICTION",
        "riskAssessmentMeta.reasonCode",
        "NO_IDENTIFIED_RISK与风险事项、事实缺口或例外事项矛盾",
      );
    }
  }

  if (answer.factualGaps.length > 0 && !insufficientEvidenceResult) {
    if (RISK_RANK[recalculated.overallRisk] < RISK_RANK.medium) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_FACT_GAP_RISK_TOO_LOW",
        "factualGaps",
        "存在事实缺口时重算总体风险不得低于中",
      );
    }
    if (RISK_RANK[answer.overallRisk] < RISK_RANK.medium) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_FACT_GAP_RISK_TOO_LOW",
        "overallRisk",
        "存在事实缺口时保存的总体风险不得低于中",
      );
    }
  }

  if (answer.exceptionsToVerify.length > 0 && !insufficientEvidenceResult) {
    if (RISK_RANK[recalculated.overallRisk] < RISK_RANK.medium) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_EXCEPTION_RISK_TOO_LOW",
        "exceptionsToVerify",
        "存在待核实例外时重算总体风险不得低于中",
      );
    }
    if (RISK_RANK[answer.overallRisk] < RISK_RANK.medium) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_EXCEPTION_RISK_TOO_LOW",
        "overallRisk",
        "存在待核实例外时保存的总体风险不得低于中",
      );
    }
  }

  if (answer.overallRisk === "insufficient_evidence") {
    const hasDeterministicHigh = answer.riskItems.some(
      (item) => item.riskLevel === "high",
    );
    if (hasDeterministicHigh || !insufficientEvidence) {
      pushError(
        errors,
        "REVIEW_CONSISTENCY_INSUFFICIENT_EVIDENCE_CONTRADICTION",
        "overallRisk",
        "证据不足结果不得同时包含确定性高风险结论，或缺少证据不足条件",
      );
    }
  }

  return { valid: errors.length === 0, errors };
}
