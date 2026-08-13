import {
  buildRiskAssessmentBasisView,
  LEGACY_RISK_ASSESSMENT_NOTICE,
  RISK_ASSESSMENT_DISCLAIMER,
} from "@/lib/review/explain-overall-risk";
import {
  buildReviewGenerationMetaView,
  LEGACY_GENERATION_META_NOTICE,
} from "@/lib/review/format-review-generation-meta-view";
import {
  formatHumanReviewEventTime,
  formatHumanReviewEventTransition,
  shouldShowLegacyHumanReviewNotice,
  type HumanReviewEventRecord,
} from "@/lib/review/human-review-events";
import {
  formatHumanReviewCommentForDisplay,
  normalizeHumanReviewComment,
} from "@/lib/review/normalize-human-review-comment";
import { formatLegalLocation } from "@/lib/legal/format-legal-reference";
import type { HumanReviewInfo } from "@/types/human-review";
import { HUMAN_REVIEW_STATUS_LABELS } from "@/types/human-review";
import type {
  PolicyReviewPayload,
  PolicyReviewSource,
} from "@/types/policy-review";
import {
  POLICY_REVIEW_DISCLAIMER,
  POLICY_REVIEW_ITEM_RISK_LABELS,
  POLICY_REVIEW_RISK_TYPE_LABELS,
} from "@/types/policy-review";

export const REVIEW_EXPORT_TITLE = "公平竞争审查AI初步分析报告";

export const REVIEW_EXPORT_FORBIDDEN_PHRASES = [
  "最终审查结论",
  "合法性结论",
  "审查通过",
  "审查不通过",
  "认定违法",
  "无风险",
  "完全符合规定",
  "最终风险等级",
] as const;

export type ReviewExportRiskItemView = {
  title: string;
  riskLevelLabel: string;
  riskTypeLabel: string;
  policyLocation: string;
  policyExcerpt: string;
  issue: string;
  analysis: string;
  legalBasis: string;
  missingFacts: string[];
  recommendation: string;
};

export type ReviewExportSourceView = {
  sourceId: string;
  title: string;
  location: string | null;
  content: string;
};

export type ReviewExportHumanReviewEventView = {
  timeLabel: string;
  statusTransition: string;
  comment: string;
};

export type ReviewExportView = {
  title: string;
  policyName: string;
  issuingAuthority: string;
  taskCode: string;
  reviewedAt: string;
  summary: string;
  reviewScope: string;
  knownFacts: string[];
  applicableStandards: Array<{
    title: string;
    description: string;
    citationIds: string[];
  }>;
  recommendations: string[];
  disclaimer: string;

  aiAssessment: {
    sectionTitle: string;
    overallRiskLabel: string;
    disclaimer: string;
    reasonExplanation: string | null;
    riskCountsLine: string | null;
    verificationLine: string | null;
    ruleVersion: string | null;
    isLegacy: boolean;
  };

  riskItems: ReviewExportRiskItemView[];
  factualGaps: string[];
  exceptionsToVerify: string[];
  sources: ReviewExportSourceView[];

  humanReview: {
    sectionTitle: string;
    currentStatusLabel: string;
    currentComment: string;
    updatedAtLabel: string;
    events: ReviewExportHumanReviewEventView[];
    eventsEmptyLabel: string;
    showLegacyEventsNotice: boolean;
  };

  generationMeta: {
    sectionTitle: string;
    resultSchemaVersion: string | null;
    promptVersion: string | null;
    retrievalVersion: string | null;
    riskRuleVersion: string | null;
    modelLabel: string | null;
    embeddingLabel: string | null;
    retrievalLine: string | null;
    generatedAtLabel: string | null;
    isLegacy: boolean;
  };

  legacyNotices: string[];
};

export type BuildReviewExportViewInput = {
  policyName: string;
  issuingAuthority: string;
  taskCode: string;
  reviewedAt: string;
  answer: PolicyReviewPayload;
  sources: PolicyReviewSource[];
  humanReview: HumanReviewInfo;
  humanReviewEvents: HumanReviewEventRecord[];
};

function formatPolicySegmentLocation(
  policySegmentIds: string[] | undefined,
): string {
  if (!policySegmentIds || policySegmentIds.length === 0) {
    return "未标注政策段落位置";
  }
  return policySegmentIds.join("、");
}

function formatCitationBasis(citationIds: string[]): string {
  if (citationIds.length === 0) {
    return "未标注规范依据编号";
  }
  return citationIds.map((id) => `[${id}]`).join("、");
}

function buildRiskItemViews(answer: PolicyReviewPayload): ReviewExportRiskItemView[] {
  return answer.riskItems.map((item) => ({
    title: item.title,
    riskLevelLabel: POLICY_REVIEW_ITEM_RISK_LABELS[item.riskLevel],
    riskTypeLabel: POLICY_REVIEW_RISK_TYPE_LABELS[item.riskType],
    policyLocation: formatPolicySegmentLocation(item.policySegmentIds),
    policyExcerpt: item.policyExcerpt,
    issue: item.issue,
    analysis: item.analysis,
    legalBasis: formatCitationBasis(item.citationIds),
    missingFacts: item.missingFacts,
    recommendation: item.recommendation,
  }));
}

function buildSourceViews(sources: PolicyReviewSource[]): ReviewExportSourceView[] {
  return sources.map((source) => ({
    sourceId: source.sourceId,
    title: `${source.documentTitle}${
      source.issuingAuthority ? `（${source.issuingAuthority}）` : ""
    }`,
    location: formatLegalLocation({
      documentTitle: source.documentTitle,
      sectionPath: source.sectionPath,
      articleNumber: source.articleNumber,
      paragraphNumber: source.paragraphNumber,
    }),
    content: source.content,
  }));
}

/**
 * 将已保存的审查结果转换为 Word / PDF 共用的只读导出视图。
 * 不重新计算风险、不调用模型、不修改原始对象。
 */
export function buildReviewExportView(
  input: BuildReviewExportViewInput,
): ReviewExportView {
  const basis = buildRiskAssessmentBasisView(input.answer);
  const generationView = buildReviewGenerationMetaView(
    input.answer.reviewGenerationMeta,
  );
  const legacyNotices: string[] = [];

  if (basis.isLegacy) {
    legacyNotices.push(LEGACY_RISK_ASSESSMENT_NOTICE);
  }
  if (!generationView) {
    legacyNotices.push(LEGACY_GENERATION_META_NOTICE);
  }

  const showLegacyEventsNotice = shouldShowLegacyHumanReviewNotice({
    events: input.humanReviewEvents,
    currentStatus: input.humanReview.status,
    currentNote: normalizeHumanReviewComment(input.humanReview.note),
  });

  const events = [...input.humanReviewEvents]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((event) => ({
      timeLabel: formatHumanReviewEventTime(event.createdAt),
      statusTransition: formatHumanReviewEventTransition(event),
      comment: formatHumanReviewCommentForDisplay(event.comment),
    }));

  return {
    title: REVIEW_EXPORT_TITLE,
    policyName: input.policyName,
    issuingAuthority: input.issuingAuthority,
    taskCode: input.taskCode,
    reviewedAt: input.reviewedAt,
    summary: input.answer.summary,
    reviewScope: input.answer.reviewScope,
    knownFacts: input.answer.knownFacts,
    applicableStandards: input.answer.applicableStandards,
    recommendations: input.answer.recommendations,
    disclaimer: input.answer.disclaimer || POLICY_REVIEW_DISCLAIMER,
    aiAssessment: {
      sectionTitle: "AI初步风险提示",
      overallRiskLabel: basis.currentPrompt,
      disclaimer: RISK_ASSESSMENT_DISCLAIMER,
      reasonExplanation: basis.reasonExplanation,
      riskCountsLine: basis.riskCountsLine,
      verificationLine: basis.verificationLine,
      ruleVersion: basis.ruleVersion,
      isLegacy: basis.isLegacy,
    },
    riskItems: buildRiskItemViews(input.answer),
    factualGaps: input.answer.factualGaps,
    exceptionsToVerify: input.answer.exceptionsToVerify,
    sources: buildSourceViews(input.sources),
    humanReview: {
      sectionTitle: "人工复核情况",
      currentStatusLabel: HUMAN_REVIEW_STATUS_LABELS[input.humanReview.status],
      currentComment: formatHumanReviewCommentForDisplay(input.humanReview.note),
      updatedAtLabel:
        input.humanReview.reviewedAt ?? "本报告尚未经人工复核。",
      events,
      eventsEmptyLabel: "暂无人工复核记录。",
      showLegacyEventsNotice,
    },
    generationMeta: {
      sectionTitle: "生成与规则版本",
      resultSchemaVersion: generationView?.resultSchemaVersion ?? null,
      promptVersion: generationView?.promptVersion ?? null,
      retrievalVersion: generationView?.retrievalVersion ?? null,
      riskRuleVersion: generationView?.riskRuleVersion ?? null,
      modelLabel: generationView?.modelLine ?? null,
      embeddingLabel: generationView?.embeddingLine ?? null,
      retrievalLine: generationView?.retrievalLine ?? null,
      generatedAtLabel: generationView?.generatedAtLabel ?? null,
      isLegacy: !generationView,
    },
    legacyNotices,
  };
}

export function collectReviewExportText(view: ReviewExportView): string {
  const parts = [
    view.title,
    view.aiAssessment.overallRiskLabel,
    view.aiAssessment.disclaimer,
    view.aiAssessment.reasonExplanation ?? "",
    view.aiAssessment.riskCountsLine ?? "",
    view.aiAssessment.verificationLine ?? "",
    view.humanReview.currentStatusLabel,
    view.humanReview.currentComment,
    ...view.legacyNotices,
  ];
  return parts.join("\n");
}

export function containsForbiddenExportPhrase(text: string): boolean {
  return REVIEW_EXPORT_FORBIDDEN_PHRASES.some((phrase) => text.includes(phrase));
}
