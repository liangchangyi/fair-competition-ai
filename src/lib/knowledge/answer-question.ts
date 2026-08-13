import "server-only";

import { getDeepSeekConfig } from "@/lib/deepseek/config";
import { retrieveMergedAnswerSources } from "@/lib/knowledge/answer-retrieval";
import {
  GroundedAnswerGenerationError,
  generateGroundedKnowledgeAnswer,
} from "@/lib/knowledge/generate-grounded-answer";
import { getEmbeddingGenerationStats } from "@/lib/knowledge/embedding-stats";
import {
  KNOWLEDGE_NO_COMPLETED_EMBEDDINGS_MESSAGE,
  KNOWLEDGE_RETRIEVAL_UNAVAILABLE_MESSAGE,
  KNOWLEDGE_STATS_UNAVAILABLE_MESSAGE,
} from "@/lib/knowledge/knowledge-retrieval-query-names";
import { REGION_DOCUMENT_PROBE_UNAVAILABLE_MESSAGE } from "@/lib/knowledge/region-retrieval-query-names";
import type {
  KnowledgeAnswerErrorCode,
  KnowledgeAnswerMeta,
  KnowledgeAnswerSource,
  KnowledgeAnswerSuccess,
} from "@/types/knowledge-answer";
import {
  MAX_ANSWER_QUESTION_LENGTH,
  MIN_ANSWER_QUESTION_LENGTH,
} from "@/types/knowledge-answer";

export class KnowledgeAnswerServiceError extends Error {
  readonly code: KnowledgeAnswerErrorCode;
  readonly status: number;
  readonly sources?: KnowledgeAnswerSource[];
  readonly meta?: Partial<KnowledgeAnswerMeta>;

  constructor(
    code: KnowledgeAnswerServiceError["code"],
    message: string,
    status: number,
    options?: {
      sources?: KnowledgeAnswerSource[];
      meta?: Partial<KnowledgeAnswerMeta>;
    },
  ) {
    super(message);
    this.name = "KnowledgeAnswerServiceError";
    this.code = code;
    this.status = status;
    this.sources = options?.sources;
    this.meta = options?.meta;
  }
}

function validateQuestion(question: string): string {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new KnowledgeAnswerServiceError(
      "ANSWER_QUESTION_EMPTY",
      "请输入需要分析的问题",
      400,
    );
  }
  if (trimmed.length < MIN_ANSWER_QUESTION_LENGTH) {
    throw new KnowledgeAnswerServiceError(
      "ANSWER_QUESTION_TOO_SHORT",
      "问题内容过短",
      400,
    );
  }
  if (trimmed.length > MAX_ANSWER_QUESTION_LENGTH) {
    throw new KnowledgeAnswerServiceError(
      "ANSWER_QUESTION_TOO_LONG",
      "问题不能超过1500个字符",
      400,
    );
  }
  return trimmed;
}

function buildBaseMeta(input: {
  retrievedCount: number;
  usedSourceCount: number;
  citedSourceCount: number;
  generationModel: string | null;
  retrievalPartialDegraded?: boolean;
}): KnowledgeAnswerMeta {
  return {
    retrievedCount: input.retrievedCount,
    usedSourceCount: input.usedSourceCount,
    citedSourceCount: input.citedSourceCount,
    embeddingModel: "text-embedding-v4",
    embeddingDimensions: 1024,
    generationProvider: "DeepSeek",
    generationModel: input.generationModel,
    generatedAt: new Date().toISOString(),
    ...(input.retrievalPartialDegraded
      ? { retrievalPartialDegraded: true }
      : {}),
  };
}

function mapRetrievalPermissionFailure(
  branches: Array<{ safeErrorCode?: string }>,
): boolean {
  return branches.some(
    (branch) => branch.safeErrorCode === "SEARCH_PERMISSION_DENIED",
  );
}

export async function answerKnowledgeQuestion(input: {
  question: string;
}): Promise<KnowledgeAnswerSuccess> {
  const question = validateQuestion(input.question);

  const statsResult = await getEmbeddingGenerationStats();
  if (!statsResult.ok) {
    throw new KnowledgeAnswerServiceError(
      "ANSWER_STATS_DATA_UNAVAILABLE",
      KNOWLEDGE_STATS_UNAVAILABLE_MESSAGE,
      503,
    );
  }
  if (statsResult.stats.completed === 0) {
    throw new KnowledgeAnswerServiceError(
      "ANSWER_NO_COMPLETED_EMBEDDINGS",
      KNOWLEDGE_NO_COMPLETED_EMBEDDINGS_MESSAGE,
      409,
    );
  }

  const retrievalOutcome = await retrieveMergedAnswerSources({ question });

  if (retrievalOutcome.kind === "failed") {
    if (mapRetrievalPermissionFailure(retrievalOutcome.branches)) {
      throw new KnowledgeAnswerServiceError(
        "ANSWER_PERMISSION_DENIED",
        "当前账号无权访问知识库问答",
        403,
      );
    }

    const regionProbeFailed = retrievalOutcome.branches.some(
      (branch) =>
        branch.safeErrorCode === "REGION_DOCUMENT_PROBE_UNAVAILABLE",
    );

    throw new KnowledgeAnswerServiceError(
      "ANSWER_RETRIEVAL_DATA_UNAVAILABLE",
      regionProbeFailed
        ? REGION_DOCUMENT_PROBE_UNAVAILABLE_MESSAGE
        : KNOWLEDGE_RETRIEVAL_UNAVAILABLE_MESSAGE,
      503,
    );
  }

  if (retrievalOutcome.kind === "no_results") {
    throw new KnowledgeAnswerServiceError(
      "ANSWER_NO_RELEVANT_SOURCES",
      "当前知识库未检索到足以支持分析的相关材料",
      404,
    );
  }

  const { sources, partialDegraded } = retrievalOutcome;

  try {
    getDeepSeekConfig();
  } catch {
    throw new KnowledgeAnswerServiceError(
      "ANSWER_MODEL_FAILED",
      "模型服务未正确配置，暂无法生成初步分析",
      500,
      {
        sources,
        meta: buildBaseMeta({
          retrievedCount: sources.length,
          usedSourceCount: sources.length,
          citedSourceCount: 0,
          generationModel: null,
          retrievalPartialDegraded: partialDegraded,
        }),
      },
    );
  }

  try {
    const generated = await generateGroundedKnowledgeAnswer({
      question,
      sources,
    });

    return {
      ok: true,
      answer: generated.answer,
      sources,
      meta: buildBaseMeta({
        retrievedCount: sources.length,
        usedSourceCount: generated.usedSourceCount,
        citedSourceCount: generated.answer.citedSourceIds.length,
        generationModel: generated.generationModel,
        retrievalPartialDegraded: partialDegraded,
      }),
    };
  } catch (error: unknown) {
    const partialMeta = buildBaseMeta({
      retrievedCount: sources.length,
      usedSourceCount: sources.length,
      citedSourceCount: 0,
      generationModel: null,
      retrievalPartialDegraded: partialDegraded,
    });

    if (error instanceof GroundedAnswerGenerationError) {
      throw new KnowledgeAnswerServiceError(
        error.code,
        error.message,
        error.status,
        { sources, meta: partialMeta },
      );
    }

    throw new KnowledgeAnswerServiceError(
      "ANSWER_UNKNOWN_ERROR",
      "知识问答出现未知错误",
      500,
      { sources, meta: partialMeta },
    );
  }
}

export function logKnowledgeAnswerSuccess(
  meta: KnowledgeAnswerMeta,
  answerStatus: string,
): void {
  console.error(
    [
      "operation=knowledge-answer",
      `retrieved=${meta.retrievedCount}`,
      `usedSources=${meta.usedSourceCount}`,
      `citedSources=${meta.citedSourceCount}`,
      `status=${answerStatus}`,
    ].join(" "),
  );
}

export function logKnowledgeAnswerFailure(code: string): void {
  console.error(
    `operation=knowledge-answer code=${code} status=failed`,
  );
}
