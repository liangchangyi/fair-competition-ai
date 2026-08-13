import "server-only";

import {
  EXCERPT_TRUNCATION_MARK,
  MAX_SEGMENTS_PER_RISK,
  resolvePolicySegmentExcerpt,
  type PolicyTextSegment,
} from "@/lib/review/segment-policy-text";
import type {
  PolicyReviewItemRiskLevel,
  PolicyReviewPayload,
  PolicyReviewRiskItem,
  PolicyReviewRiskLevel,
  PolicyReviewRiskType,
  PolicyReviewStandard,
} from "@/types/policy-review";

export class PolicyReviewValidationError extends Error {
  readonly code:
    | "REVIEW_INVALID_MODEL_OUTPUT"
    | "REVIEW_CITATION_VALIDATION_FAILED"
    | "REVIEW_EXCERPT_VALIDATION_FAILED"
    | "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED";

  constructor(
    code: PolicyReviewValidationError["code"],
    message: string,
  ) {
    super(message);
    this.name = "PolicyReviewValidationError";
    this.code = code;
  }
}

const OVERALL_RISKS = new Set<PolicyReviewRiskLevel>([
  "low",
  "medium",
  "high",
  "insufficient_evidence",
]);

const ITEM_RISKS = new Set<PolicyReviewItemRiskLevel>([
  "low",
  "medium",
  "high",
]);

const RISK_TYPES = new Set<PolicyReviewRiskType>([
  "market_access_exit",
  "free_flow",
  "operating_cost",
  "operating_behavior",
  "exception_review",
  "procedure",
  "other",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStringArray(
  value: unknown,
  field: string,
  maxItems: number,
  maxLength: number,
): string[] {
  if (!Array.isArray(value)) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      `${field}必须为数组`,
    );
  }
  if (value.length > maxItems) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      `${field}超出数量限制`,
    );
  }

  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new PolicyReviewValidationError(
        "REVIEW_INVALID_MODEL_OUTPUT",
        `${field}必须为字符串数组`,
      );
    }
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.length > maxLength) {
      throw new PolicyReviewValidationError(
        "REVIEW_INVALID_MODEL_OUTPUT",
        `${field}单项过长`,
      );
    }
    items.push(trimmed);
  }
  return items;
}

function readCitationIds(
  value: unknown,
  field: string,
  validSourceIds: ReadonlySet<string>,
): string[] {
  if (!Array.isArray(value)) {
    throw new PolicyReviewValidationError(
      "REVIEW_CITATION_VALIDATION_FAILED",
      `${field}必须为数组`,
    );
  }

  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new PolicyReviewValidationError(
        "REVIEW_CITATION_VALIDATION_FAILED",
        `${field}必须为字符串数组`,
      );
    }
    const id = item.trim();
    if (/^P\d+$/i.test(id)) {
      throw new PolicyReviewValidationError(
        "REVIEW_CITATION_VALIDATION_FAILED",
        `${field}不得写入政策段落编号P`,
      );
    }
    if (!/^S([1-9]|10)$/.test(id) || !validSourceIds.has(id)) {
      throw new PolicyReviewValidationError(
        "REVIEW_CITATION_VALIDATION_FAILED",
        `${field}包含无效编号`,
      );
    }
    ids.push(id);
  }
  return ids;
}

function readPolicySegmentIds(
  value: unknown,
  validSegmentIds: ReadonlySet<string>,
): string[] {
  if (!Array.isArray(value)) {
    throw new PolicyReviewValidationError(
      "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED",
      "模型未能正确定位政策原文条款，请重新生成审查结果。",
    );
  }

  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new PolicyReviewValidationError(
        "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED",
        "模型未能正确定位政策原文条款，请重新生成审查结果。",
      );
    }
    const id = item.trim().toUpperCase();
    if (/^S\d+$/i.test(id)) {
      throw new PolicyReviewValidationError(
        "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED",
        "模型未能正确定位政策原文条款，请重新生成审查结果。",
      );
    }
    if (!/^P([1-9]\d*)$/.test(id) || !validSegmentIds.has(id)) {
      throw new PolicyReviewValidationError(
        "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED",
        "模型未能正确定位政策原文条款，请重新生成审查结果。",
      );
    }
    if (!ids.includes(id)) {
      ids.push(id);
    }
  }

  if (ids.length === 0 || ids.length > MAX_SEGMENTS_PER_RISK) {
    throw new PolicyReviewValidationError(
      "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED",
      "模型未能正确定位政策原文条款，请重新生成审查结果。",
    );
  }

  return ids;
}

/**
 * 校验服务器生成摘录是否来自原文（忽略【节选】标记）。
 * 与段落切分一致：仅统一换行。
 * 多段合并时用单换行拼接，原文可能是双换行，故按行分别校验均来自原文。
 */
export function assertExcerptInPolicy(
  excerpt: string,
  policyText: string,
): void {
  const body = excerpt.endsWith(EXCERPT_TRUNCATION_MARK)
    ? excerpt.slice(0, -EXCERPT_TRUNCATION_MARK.length)
    : excerpt;

  const normalizedPolicy = policyText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  if (!body) {
    throw new PolicyReviewValidationError(
      "REVIEW_EXCERPT_VALIDATION_FAILED",
      "政策原文摘录未通过校验",
    );
  }

  if (normalizedPolicy.includes(body)) {
    return;
  }

  const parts = body
    .split("\n")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    throw new PolicyReviewValidationError(
      "REVIEW_EXCERPT_VALIDATION_FAILED",
      "政策原文摘录未通过校验",
    );
  }

  for (const part of parts) {
    if (!normalizedPolicy.includes(part)) {
      throw new PolicyReviewValidationError(
        "REVIEW_EXCERPT_VALIDATION_FAILED",
        "政策原文摘录未通过校验",
      );
    }
  }
}

function readStandards(
  value: unknown,
  validSourceIds: ReadonlySet<string>,
): PolicyReviewStandard[] {
  if (!Array.isArray(value)) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "applicableStandards必须为数组",
    );
  }
  if (value.length > 10) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "applicableStandards超出数量限制",
    );
  }

  const standards: PolicyReviewStandard[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      throw new PolicyReviewValidationError(
        "REVIEW_INVALID_MODEL_OUTPUT",
        "applicableStandards结构无效",
      );
    }
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const description =
      typeof item.description === "string" ? item.description.trim() : "";
    if (!title || !description || title.length > 120 || description.length > 800) {
      throw new PolicyReviewValidationError(
        "REVIEW_INVALID_MODEL_OUTPUT",
        "applicableStandards字段无效",
      );
    }
    standards.push({
      title,
      description,
      citationIds: readCitationIds(
        item.citationIds,
        "applicableStandards.citationIds",
        validSourceIds,
      ),
    });
  }
  return standards;
}

function readRiskItems(
  value: unknown,
  input: {
    policyText: string;
    segmentMap: ReadonlyMap<string, PolicyTextSegment>;
    validSegmentIds: ReadonlySet<string>;
    validSourceIds: ReadonlySet<string>;
  },
): PolicyReviewRiskItem[] {
  if (!Array.isArray(value)) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "riskItems必须为数组",
    );
  }
  if (value.length > 10) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "riskItems超出数量限制",
    );
  }

  const items: PolicyReviewRiskItem[] = [];
  const seenExcerpts = new Set<string>();

  for (const item of value) {
    if (!isRecord(item)) {
      throw new PolicyReviewValidationError(
        "REVIEW_INVALID_MODEL_OUTPUT",
        "riskItems结构无效",
      );
    }

    const id = typeof item.id === "string" ? item.id.trim() : "";
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const riskType = item.riskType;
    const riskLevel = item.riskLevel;
    const issue = typeof item.issue === "string" ? item.issue.trim() : "";
    const analysis =
      typeof item.analysis === "string" ? item.analysis.trim() : "";
    const recommendation =
      typeof item.recommendation === "string" ? item.recommendation.trim() : "";
    const excerptHint =
      typeof item.excerptHint === "string" ? item.excerptHint.trim() : null;

    if (
      !id ||
      !title ||
      typeof riskType !== "string" ||
      !RISK_TYPES.has(riskType as PolicyReviewRiskType) ||
      typeof riskLevel !== "string" ||
      !ITEM_RISKS.has(riskLevel as PolicyReviewItemRiskLevel) ||
      !issue ||
      !analysis ||
      analysis.length > 1_500 ||
      !recommendation
    ) {
      throw new PolicyReviewValidationError(
        "REVIEW_INVALID_MODEL_OUTPUT",
        "riskItems字段无效",
      );
    }

    const policySegmentIds = readPolicySegmentIds(
      item.policySegmentIds,
      input.validSegmentIds,
    );

    let policyExcerpt: string;
    try {
      const resolved = resolvePolicySegmentExcerpt({
        segmentIds: policySegmentIds,
        segmentMap: input.segmentMap,
        excerptHint,
      });
      policyExcerpt = resolved.excerpt;
    } catch (error: unknown) {
      if (error instanceof Error && error.message === "EXCERPT_NOT_IN_ORIGINAL") {
        throw new PolicyReviewValidationError(
          "REVIEW_EXCERPT_VALIDATION_FAILED",
          "政策原文摘录未通过校验",
        );
      }
      throw new PolicyReviewValidationError(
        "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED",
        "模型未能正确定位政策原文条款，请重新生成审查结果。",
      );
    }

    // 服务器生成摘录必须能在规范化前的原文中找到（忽略【节选】）
    assertExcerptInPolicy(policyExcerpt, input.policyText);

    const excerptKey = policyExcerpt.endsWith(EXCERPT_TRUNCATION_MARK)
      ? policyExcerpt.slice(0, -EXCERPT_TRUNCATION_MARK.length)
      : policyExcerpt;
    if (seenExcerpts.has(excerptKey)) {
      continue;
    }
    seenExcerpts.add(excerptKey);

    const citationIds = readCitationIds(
      item.citationIds,
      "riskItems.citationIds",
      input.validSourceIds,
    );
    if (citationIds.length === 0) {
      throw new PolicyReviewValidationError(
        "REVIEW_CITATION_VALIDATION_FAILED",
        "每个风险事项至少需要一个有效引用",
      );
    }

    items.push({
      id,
      title,
      riskType: riskType as PolicyReviewRiskType,
      riskLevel: riskLevel as PolicyReviewItemRiskLevel,
      policyExcerpt,
      policySegmentIds,
      issue,
      analysis,
      citationIds,
      missingFacts: readStringArray(item.missingFacts, "missingFacts", 8, 300),
      recommendation,
    });
  }

  return items;
}

export function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return trimmed;
}

export function parsePolicyReviewJson(raw: string): unknown {
  try {
    return JSON.parse(extractJsonText(raw)) as unknown;
  } catch {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "模型输出不是合法JSON",
    );
  }
}

export function validatePolicyReviewPayload(
  value: unknown,
  input: {
    policyText: string;
    segments: readonly PolicyTextSegment[];
    segmentMap: ReadonlyMap<string, PolicyTextSegment>;
    validSourceIds: ReadonlySet<string>;
  },
): PolicyReviewPayload {
  if (!isRecord(value)) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "根对象无效",
    );
  }

  const overallRisk = value.overallRisk;
  if (
    typeof overallRisk !== "string" ||
    !OVERALL_RISKS.has(overallRisk as PolicyReviewRiskLevel)
  ) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "overallRisk无效",
    );
  }

  const summary = typeof value.summary === "string" ? value.summary.trim() : "";
  const reviewScope =
    typeof value.reviewScope === "string" ? value.reviewScope.trim() : "";
  const disclaimer =
    typeof value.disclaimer === "string" ? value.disclaimer.trim() : "";

  if (!summary || summary.length > 1_000 || !reviewScope || !disclaimer) {
    throw new PolicyReviewValidationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "摘要字段无效",
    );
  }

  const validSegmentIds = new Set(
    input.segments.map((segment) => segment.segmentId),
  );

  const knownFacts = readStringArray(value.knownFacts, "knownFacts", 10, 400);
  const applicableStandards = readStandards(
    value.applicableStandards,
    input.validSourceIds,
  );
  const riskItems = readRiskItems(value.riskItems, {
    policyText: input.policyText,
    segmentMap: input.segmentMap,
    validSegmentIds,
    validSourceIds: input.validSourceIds,
  });
  const factualGaps = readStringArray(value.factualGaps, "factualGaps", 12, 400);
  const exceptionsToVerify = readStringArray(
    value.exceptionsToVerify,
    "exceptionsToVerify",
    10,
    400,
  );
  const recommendations = readStringArray(
    value.recommendations,
    "recommendations",
    10,
    400,
  );
  const citedSourceIds = readCitationIds(
    value.citedSourceIds,
    "citedSourceIds",
    input.validSourceIds,
  );

  const used = new Set<string>();
  for (const standard of applicableStandards) {
    for (const id of standard.citationIds) used.add(id);
  }
  for (const item of riskItems) {
    for (const id of item.citationIds) used.add(id);
  }

  const citedSorted = [...citedSourceIds].sort().join(",");
  const usedSorted = [...used].sort().join(",");
  if (citedSorted !== usedSorted) {
    throw new PolicyReviewValidationError(
      "REVIEW_CITATION_VALIDATION_FAILED",
      "citedSourceIds必须与实际引用集合一致",
    );
  }

  if (
    overallRisk !== "insufficient_evidence" &&
    riskItems.length > 0 &&
    used.size === 0
  ) {
    throw new PolicyReviewValidationError(
      "REVIEW_CITATION_VALIDATION_FAILED",
      "风险事项缺少有效引用",
    );
  }

  // 刻意不返回模型可能附带的 riskAssessmentMeta / reviewGenerationMeta；由服务器写入
  return {
    overallRisk: overallRisk as PolicyReviewRiskLevel,
    summary,
    reviewScope,
    knownFacts,
    applicableStandards,
    riskItems,
    factualGaps,
    exceptionsToVerify,
    recommendations,
    disclaimer,
    citedSourceIds,
  };
}
