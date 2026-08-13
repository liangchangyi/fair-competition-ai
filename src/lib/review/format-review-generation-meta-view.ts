import type { PolicyReviewGenerationMeta } from "@/types/policy-review";

export const LEGACY_GENERATION_META_NOTICE =
  "该记录生成于版本追踪功能上线前，暂无完整生成版本信息。";

export type ReviewGenerationMetaView = {
  resultSchemaVersion: string;
  promptVersion: string;
  retrievalVersion: string;
  riskRuleVersion: string;
  modelLine: string;
  embeddingLine: string;
  retrievalLine: string;
  generatedAtLabel: string;
  isLegacy: boolean;
};

function formatGeneratedAtLabel(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    return iso;
  }

  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") + ` ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function buildReviewGenerationMetaView(
  meta: PolicyReviewGenerationMeta | null | undefined,
): ReviewGenerationMetaView | null {
  if (!meta) {
    return null;
  }

  return {
    resultSchemaVersion: meta.resultSchemaVersion,
    promptVersion: meta.promptVersion,
    retrievalVersion: meta.retrievalVersion,
    riskRuleVersion: meta.riskRuleVersion,
    modelLine: `${meta.model.provider} / ${meta.model.name}`,
    embeddingLine: `${meta.embedding.provider} / ${meta.embedding.name}`,
    retrievalLine: `共${meta.retrieval.sourceCount}条，实际引用${meta.retrieval.citedSourceCount}条`,
    generatedAtLabel: formatGeneratedAtLabel(meta.generatedAt),
    isLegacy: false,
  };
}
