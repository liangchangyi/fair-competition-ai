import {
  REVIEW_PROMPT_VERSION,
  REVIEW_RESULT_SCHEMA_VERSION,
  REVIEW_RETRIEVAL_VERSION,
} from "@/lib/review/review-generation-version";
import { RISK_RULE_VERSION } from "@/lib/review/risk-rule-version";
import type {
  PolicyReviewGenerationMeta,
  PolicyReviewPayload,
} from "@/types/policy-review";

const SOURCE_CITATION_PATTERN = /^S\d+$/;

/** 从风险事项 citationIds 统计唯一有效 S 编号（不含 P 编号） */
export function countUniqueCitedSourceIds(
  answer: PolicyReviewPayload,
): number {
  const seen = new Set<string>();
  for (const item of answer.riskItems) {
    for (const id of item.citationIds) {
      if (SOURCE_CITATION_PATTERN.test(id)) {
        seen.add(id);
      }
    }
  }
  return seen.size;
}

export type BuildReviewGenerationMetaCoreInput = {
  answer: PolicyReviewPayload;
  sourceCount: number;
  topK: number;
  model: {
    provider: string;
    name: string;
  };
  embedding: {
    provider: string;
    name: string;
  };
  generatedAt?: string;
};

export function buildReviewGenerationMetaCore(
  input: BuildReviewGenerationMetaCoreInput,
): PolicyReviewGenerationMeta {
  const citedSourceCount = countUniqueCitedSourceIds(input.answer);

  return {
    resultSchemaVersion: REVIEW_RESULT_SCHEMA_VERSION,
    promptVersion: REVIEW_PROMPT_VERSION,
    retrievalVersion: REVIEW_RETRIEVAL_VERSION,
    riskRuleVersion: RISK_RULE_VERSION,
    model: input.model,
    embedding: input.embedding,
    retrieval: {
      topK: input.topK,
      sourceCount: input.sourceCount,
      citedSourceCount,
    },
    generatedAt: input.generatedAt ?? new Date().toISOString(),
  };
}

/** 丢弃模型可能附带的 reviewGenerationMeta，写入服务器生成值 */
export function applyReviewGenerationMetaCore(
  answer: PolicyReviewPayload,
  meta: PolicyReviewGenerationMeta,
): PolicyReviewPayload {
  const rest: PolicyReviewPayload = { ...answer };
  delete rest.reviewGenerationMeta;
  return {
    ...rest,
    reviewGenerationMeta: meta,
  };
}

export function applyReviewGenerationMetaFromParts(
  answer: PolicyReviewPayload,
  input: Omit<BuildReviewGenerationMetaCoreInput, "answer">,
): PolicyReviewPayload {
  return applyReviewGenerationMetaCore(
    answer,
    buildReviewGenerationMetaCore({
      answer,
      ...input,
    }),
  );
}
