import "server-only";

import {
  DEEPSEEK_MODEL_PROVIDER,
  getDeepSeekModelName,
} from "@/lib/deepseek/model-identity";
import {
  EMBEDDING_MODEL_PROVIDER,
  getEmbeddingModelName,
} from "@/lib/embedding/model-identity";
import {
  applyReviewGenerationMetaFromParts,
  buildReviewGenerationMetaCore,
  countUniqueCitedSourceIds,
  type BuildReviewGenerationMetaCoreInput,
} from "@/lib/review/review-generation-meta-core";
import { REVIEW_MATCH_COUNT } from "@/lib/review/review-retrieval-config";
import type {
  PolicyReviewGenerationMeta,
  PolicyReviewPayload,
} from "@/types/policy-review";

export { countUniqueCitedSourceIds };

export type BuildReviewGenerationMetaInput = {
  answer: PolicyReviewPayload;
  /** 本次实际进入模型上下文的规范来源数量 */
  sourceCount: number;
  generatedAt?: string;
};

export function buildReviewGenerationMeta(
  input: BuildReviewGenerationMetaInput,
): PolicyReviewGenerationMeta {
  return buildReviewGenerationMetaCore({
    answer: input.answer,
    sourceCount: input.sourceCount,
    generatedAt: input.generatedAt,
    topK: REVIEW_MATCH_COUNT,
    model: {
      provider: DEEPSEEK_MODEL_PROVIDER,
      name: getDeepSeekModelName(),
    },
    embedding: {
      provider: EMBEDDING_MODEL_PROVIDER,
      name: getEmbeddingModelName(),
    },
  });
}

/** 丢弃模型可能附带的 reviewGenerationMeta，写入服务器生成值 */
export function applyReviewGenerationMeta(
  answer: PolicyReviewPayload,
  input: Omit<BuildReviewGenerationMetaInput, "answer">,
): PolicyReviewPayload {
  return applyReviewGenerationMetaFromParts(answer, {
    sourceCount: input.sourceCount,
    generatedAt: input.generatedAt,
    topK: REVIEW_MATCH_COUNT,
    model: {
      provider: DEEPSEEK_MODEL_PROVIDER,
      name: getDeepSeekModelName(),
    },
    embedding: {
      provider: EMBEDDING_MODEL_PROVIDER,
      name: getEmbeddingModelName(),
    },
  });
}

export function logReviewGenerationMetaBuild(meta: PolicyReviewGenerationMeta): void {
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
}

export type { BuildReviewGenerationMetaCoreInput };
