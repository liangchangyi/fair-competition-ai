import { formatDateTimeStable } from "@/lib/history/format";
import {
  mapOverallRiskLabel,
  mapPolicyTypeLabel,
  mapReviewStatusLabel,
  mapRiskLevelLabel,
  mapScopeStatusLabel,
} from "@/lib/history/labels";
import type {
  ReviewCitationRow,
  ReviewResultPayloadRow,
  ReviewResultRow,
  ReviewTaskRow,
} from "@/types/database";
import type {
  HistoryRecord,
  HistoryRiskResult,
} from "@/types/history";
import {
  HUMAN_REVIEW_STATUS_LABELS,
  mapHumanReviewFields,
} from "@/types/human-review";
import type { PolicyReviewPayload } from "@/types/policy-review";
import {
  POLICY_REVIEW_RISK_TYPE_LABELS,
  type PolicyReviewRiskType,
} from "@/types/policy-review";

export { HUMAN_REVIEW_STATUS_LABELS };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCitationRow(value: unknown): ReviewCitationRow | null {
  if (!isRecord(value)) {
    return null;
  }

  const citation: ReviewCitationRow = {};

  if (typeof value.sourceType === "string") {
    citation.sourceType = value.sourceType;
  }
  if (typeof value.sourceName === "string") {
    citation.sourceName = value.sourceName;
  }
  if (typeof value.referenceNumber === "string") {
    citation.referenceNumber = value.referenceNumber;
  }
  if (typeof value.summary === "string") {
    citation.summary = value.summary;
  }
  if (typeof value.sourceRecordId === "string") {
    citation.sourceRecordId = value.sourceRecordId;
  }
  if (typeof value.documentTitle === "string") {
    citation.sourceName = value.documentTitle;
  }
  if (typeof value.sourceId === "string") {
    citation.referenceNumber = value.sourceId;
  }

  return citation;
}

function parseCitations(value: unknown): ReviewCitationRow[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map(parseCitationRow)
    .filter((item): item is ReviewCitationRow => item !== null);
}

function citationToSummary(citation: ReviewCitationRow): string {
  const parts = [
    citation.sourceName,
    citation.referenceNumber,
    citation.summary,
  ].filter((part): part is string => Boolean(part && part.trim()));

  if (parts.length > 0) {
    return parts.join(" · ");
  }

  if (citation.sourceType) {
    return citation.sourceType;
  }

  return "引用依据";
}

function mapRiskTypeLabel(riskType: string): string {
  if (riskType in POLICY_REVIEW_RISK_TYPE_LABELS) {
    return POLICY_REVIEW_RISK_TYPE_LABELS[riskType as PolicyReviewRiskType];
  }
  return riskType;
}

function parsePayload(value: unknown): PolicyReviewPayload | null {
  if (!isRecord(value)) {
    return null;
  }
  if (typeof value.summary !== "string" || !Array.isArray(value.riskItems)) {
    return null;
  }
  return value as unknown as PolicyReviewPayload;
}

function mapPayloadToRiskResults(
  payload: PolicyReviewPayload,
): HistoryRiskResult[] {
  return payload.riskItems.map((item, index) => ({
    sequenceNumber: index + 1,
    originalClause: item.policyExcerpt,
    riskType: mapRiskTypeLabel(item.riskType),
    reviewCategory: item.title,
    riskLevel: mapRiskLevelLabel(item.riskLevel),
    analysis: item.analysis,
    legalBasis: item.issue,
    exceptionAnalysis: null,
    missingFacts: item.missingFacts,
    revisionSuggestion: item.recommendation,
    citationSummaries: item.citationIds.map((id) => `[${id}]`),
  }));
}

export function mapReviewResultRowToRiskSummary(
  row: ReviewResultRow,
): HistoryRiskResult {
  const citations = parseCitations(row.citations);

  return {
    sequenceNumber: row.sequence_number,
    originalClause: row.original_clause,
    riskType: row.risk_type,
    reviewCategory: row.review_category?.trim() || "未分类",
    riskLevel: mapRiskLevelLabel(row.risk_level),
    analysis: row.analysis,
    legalBasis: row.legal_basis,
    exceptionAnalysis: row.exception_analysis,
    missingFacts: row.missing_facts ?? [],
    revisionSuggestion: row.revision_suggestion,
    citationSummaries: citations.map(citationToSummary),
  };
}

export function mapReviewTaskRowToHistoryRecord(
  task: ReviewTaskRow,
  results: readonly ReviewResultRow[],
  options?: {
    resultsUnavailable?: boolean;
    payload?: ReviewResultPayloadRow | null;
  },
): HistoryRecord {
  const payload = options?.payload
    ? parsePayload(options.payload.result_json)
    : null;

  const riskResults = payload
    ? mapPayloadToRiskResults(payload)
    : [...results]
        .sort((a, b) => a.sequence_number - b.sequence_number)
        .map(mapReviewResultRowToRiskSummary);

  const humanReview = mapHumanReviewFields({
    human_review_status: options?.payload?.human_review_status,
    human_review_note: options?.payload?.human_review_note,
    reviewed_at: options?.payload?.reviewed_at,
  });

  return {
    id: task.id,
    taskId: task.task_code,
    policyName: task.policy_name,
    authority: task.issuing_authority?.trim() || "未填写",
    createdAt: formatDateTimeStable(task.created_at),
    status: mapReviewStatusLabel(task.status),
    overallRisk: mapOverallRiskLabel(task.overall_risk),
    riskClauseCount: task.risk_clause_count,
    missingFactCount: task.missing_fact_count,
    policyType: mapPolicyTypeLabel(task.policy_type),
    detail: {
      updatedAt: formatDateTimeStable(task.updated_at),
      completedAt: task.completed_at
        ? formatDateTimeStable(task.completed_at)
        : null,
      failedAt: task.failed_at ? formatDateTimeStable(task.failed_at) : null,
      scopeStatus: mapScopeStatusLabel(task.scope_status),
      scopeReason: task.scope_reason,
      citationCount: task.citation_count,
      overallConclusion: payload?.summary ?? task.overall_conclusion,
      errorMessage: task.error_message,
      modelProvider: task.model_provider,
      modelName: options?.payload?.model_name ?? task.model_name,
      promptVersion: task.prompt_version,
      riskResults,
      resultsUnavailable: options?.resultsUnavailable === true,
      payloadSummary: payload?.summary ?? null,
      factualGaps: payload?.factualGaps ?? [],
      sourceCount: Array.isArray(options?.payload?.citations_json)
        ? options.payload.citations_json.length
        : task.used_source_count ?? 0,
      humanReviewStatus: humanReview.status,
      humanReviewNote: humanReview.note,
      humanReviewedAt: humanReview.reviewedAt
        ? formatDateTimeStable(humanReview.reviewedAt)
        : null,
    },
  };
}
