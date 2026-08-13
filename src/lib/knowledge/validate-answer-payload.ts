import "server-only";

import type {
  KnowledgeAnswerPayload,
  KnowledgeAnswerSection,
  KnowledgeAnswerStatus,
} from "@/types/knowledge-answer";

export class AnswerPayloadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnswerPayloadValidationError";
  }
}

const VALID_STATUSES = new Set<KnowledgeAnswerStatus>([
  "supported",
  "insufficient_evidence",
  "out_of_scope",
]);

const LIMITS = {
  analysisMaxItems: 5,
  analysisContentMaxLength: 1_200,
  knownFactsMaxItems: 8,
  legalIssuesMaxItems: 8,
  factualGapsMaxItems: 10,
  riskNotesMaxItems: 8,
  nextStepsMaxItems: 8,
  stringItemMaxLength: 500,
  headingMaxLength: 120,
  summaryMaxLength: 800,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStringArray(
  value: unknown,
  fieldName: string,
  maxItems: number,
): string[] {
  if (!Array.isArray(value)) {
    throw new AnswerPayloadValidationError(`${fieldName}必须为数组`);
  }

  if (value.length > maxItems) {
    throw new AnswerPayloadValidationError(`${fieldName}超出数量限制`);
  }

  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new AnswerPayloadValidationError(`${fieldName}必须全部为字符串`);
    }
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed.length > LIMITS.stringItemMaxLength) {
      throw new AnswerPayloadValidationError(`${fieldName}单项过长`);
    }
    items.push(trimmed);
  }

  return items;
}

function readAnalysis(value: unknown): KnowledgeAnswerSection[] {
  if (!Array.isArray(value)) {
    throw new AnswerPayloadValidationError("analysis必须为数组");
  }

  if (value.length > LIMITS.analysisMaxItems) {
    throw new AnswerPayloadValidationError("analysis超出数量限制");
  }

  const sections: KnowledgeAnswerSection[] = [];

  for (const item of value) {
    if (!isRecord(item)) {
      throw new AnswerPayloadValidationError("analysis项结构无效");
    }

    const heading =
      typeof item.heading === "string" ? item.heading.trim() : "";
    const content =
      typeof item.content === "string" ? item.content.trim() : "";

    if (!heading || !content) {
      throw new AnswerPayloadValidationError("analysis项缺少标题或内容");
    }

    if (heading.length > LIMITS.headingMaxLength) {
      throw new AnswerPayloadValidationError("analysis标题过长");
    }

    if (content.length > LIMITS.analysisContentMaxLength) {
      throw new AnswerPayloadValidationError("analysis内容过长");
    }

    const citationIds = readCitationIdArray(item.citationIds, "analysis.citationIds");

    sections.push({ heading, content, citationIds });
  }

  return sections;
}

function readCitationIdArray(value: unknown, fieldName: string): string[] {
  if (!Array.isArray(value)) {
    throw new AnswerPayloadValidationError(`${fieldName}必须为数组`);
  }

  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new AnswerPayloadValidationError(`${fieldName}必须为字符串数组`);
    }
    const trimmed = item.trim();
    if (!/^S[1-6]$/.test(trimmed)) {
      throw new AnswerPayloadValidationError(`${fieldName}包含无效编号`);
    }
    ids.push(trimmed);
  }

  return ids;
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

export function parseAnswerPayloadJson(raw: string): unknown {
  const jsonText = extractJsonText(raw);
  try {
    return JSON.parse(jsonText) as unknown;
  } catch {
    throw new AnswerPayloadValidationError("模型输出不是合法JSON");
  }
}

export function validateAnswerPayload(
  value: unknown,
  validSourceIds: ReadonlySet<string>,
): KnowledgeAnswerPayload {
  if (!isRecord(value)) {
    throw new AnswerPayloadValidationError("根对象无效");
  }

  const status = value.status;
  if (typeof status !== "string" || !VALID_STATUSES.has(status as KnowledgeAnswerStatus)) {
    throw new AnswerPayloadValidationError("status无效");
  }

  const summary =
    typeof value.summary === "string" ? value.summary.trim() : "";
  if (!summary || summary.length > LIMITS.summaryMaxLength) {
    throw new AnswerPayloadValidationError("summary无效");
  }

  const knownFacts = readStringArray(
    value.knownFacts,
    "knownFacts",
    LIMITS.knownFactsMaxItems,
  );
  const legalIssues = readStringArray(
    value.legalIssues,
    "legalIssues",
    LIMITS.legalIssuesMaxItems,
  );
  const analysis = readAnalysis(value.analysis);
  const factualGaps = readStringArray(
    value.factualGaps,
    "factualGaps",
    LIMITS.factualGapsMaxItems,
  );
  const riskNotes = readStringArray(
    value.riskNotes,
    "riskNotes",
    LIMITS.riskNotesMaxItems,
  );
  const nextSteps = readStringArray(
    value.nextSteps,
    "nextSteps",
    LIMITS.nextStepsMaxItems,
  );
  const citedSourceIds = readCitationIdArray(
    value.citedSourceIds,
    "citedSourceIds",
  );

  for (const sourceId of citedSourceIds) {
    if (!validSourceIds.has(sourceId)) {
      throw new AnswerPayloadValidationError("citedSourceIds包含无效编号");
    }
  }

  for (const section of analysis) {
    for (const sourceId of section.citationIds) {
      if (!validSourceIds.has(sourceId)) {
        throw new AnswerPayloadValidationError("analysis引用包含无效编号");
      }
    }
  }

  return {
    status: status as KnowledgeAnswerStatus,
    summary,
    knownFacts,
    legalIssues,
    analysis,
    factualGaps,
    riskNotes,
    nextSteps,
    citedSourceIds,
  };
}

export type CitationValidationIssue = {
  code:
    | "missing_analysis_citation"
    | "cited_source_mismatch"
    | "unused_cited_source";
  message: string;
};

export function validateAnswerCitations(
  payload: KnowledgeAnswerPayload,
): CitationValidationIssue[] {
  const issues: CitationValidationIssue[] = [];
  const analysisCitationSet = new Set<string>();

  for (const section of payload.analysis) {
    for (const sourceId of section.citationIds) {
      analysisCitationSet.add(sourceId);
    }
  }

  const citedSet = new Set(payload.citedSourceIds);

  for (const sourceId of analysisCitationSet) {
    if (!citedSet.has(sourceId)) {
      issues.push({
        code: "cited_source_mismatch",
        message: `analysis引用了${sourceId}，但citedSourceIds未包含该编号`,
      });
    }
  }

  for (const sourceId of payload.citedSourceIds) {
    if (!analysisCitationSet.has(sourceId)) {
      issues.push({
        code: "unused_cited_source",
        message: `citedSourceIds包含未在analysis中使用的编号${sourceId}`,
      });
    }
  }

  const citedSorted = [...payload.citedSourceIds].sort().join(",");
  const analysisSorted = [...analysisCitationSet].sort().join(",");
  if (citedSorted !== analysisSorted) {
    issues.push({
      code: "cited_source_mismatch",
      message: "citedSourceIds必须与analysis引用编号去重集合一致",
    });
  }

  if (payload.status === "supported") {
    const hasValidCitation = payload.analysis.some(
      (section) => section.citationIds.length > 0,
    );
    if (!hasValidCitation) {
      issues.push({
        code: "missing_analysis_citation",
        message: "supported状态下至少一项analysis必须包含有效引用",
      });
    }
  }

  return issues;
}
