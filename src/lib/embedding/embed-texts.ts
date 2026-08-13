import "server-only";

import { createEmbeddingClient } from "@/lib/embedding/client";
import { getEmbeddingConfig } from "@/lib/embedding/config";
import {
  EmbeddingServiceError,
  toEmbeddingServiceError,
} from "@/lib/embedding/errors";
import type { EmbeddingBatchInput, EmbeddingBatchResult } from "@/types/embedding-generation";

const MIN_BATCH_SIZE = 1;
const MAX_BATCH_SIZE = 10;
const MAX_TEXT_LENGTH = 8000;

export async function embedTexts(
  input: EmbeddingBatchInput,
): Promise<EmbeddingBatchResult> {
  if (input.purpose !== "document") {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_BAD_REQUEST",
      message: "批量Embedding仅支持document用途",
      status: 400,
    });
  }

  const texts = input.texts.map((text) => text.trim());

  if (texts.length < MIN_BATCH_SIZE || texts.length > MAX_BATCH_SIZE) {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_BAD_REQUEST",
      message: "批量Embedding数量必须为1至10",
      status: 400,
    });
  }

  for (const text of texts) {
    if (!text) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_TEXT_INVALID",
        message: "切片正文为空或格式无效，无法生成向量",
        status: 400,
      });
    }

    if (text.length > MAX_TEXT_LENGTH) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_TEXT_TOO_LONG",
        message: "切片正文超过8000字符，无法生成向量",
        status: 400,
      });
    }
  }

  try {
    const config = getEmbeddingConfig();
    const client = createEmbeddingClient();
    const response = await client.embeddings.create({
      model: config.model,
      input: texts,
      dimensions: config.dimensions,
      encoding_format: "float",
    });

    if (!Array.isArray(response.data) || response.data.length !== texts.length) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_INVALID_RESPONSE",
        message: "百炼返回的数据结构不符合预期",
        status: 502,
      });
    }

    const embeddings: number[][] = Array.from({ length: texts.length });
    const seenIndexes = new Set<number>();

    for (const item of response.data) {
      if (typeof item.index !== "number" || !Number.isInteger(item.index)) {
        throw new EmbeddingServiceError({
          code: "EMBEDDING_INVALID_RESPONSE",
          message: "百炼返回的数据结构不符合预期",
          status: 502,
        });
      }

      if (item.index < 0 || item.index >= texts.length) {
        throw new EmbeddingServiceError({
          code: "EMBEDDING_INVALID_RESPONSE",
          message: "百炼返回的数据结构不符合预期",
          status: 502,
        });
      }

      if (seenIndexes.has(item.index)) {
        throw new EmbeddingServiceError({
          code: "EMBEDDING_INVALID_RESPONSE",
          message: "百炼返回的数据结构不符合预期",
          status: 502,
        });
      }

      seenIndexes.add(item.index);

      const embedding = item.embedding;
      if (
        !Array.isArray(embedding) ||
        !embedding.every(
          (value) => typeof value === "number" && Number.isFinite(value),
        )
      ) {
        throw new EmbeddingServiceError({
          code: "EMBEDDING_INVALID_RESPONSE",
          message: "百炼返回的数据结构不符合预期",
          status: 502,
        });
      }

      if (embedding.length !== config.dimensions) {
        throw new EmbeddingServiceError({
          code: "EMBEDDING_DIMENSION_MISMATCH",
          message: "Embedding返回维度不正确",
          status: 502,
        });
      }

      embeddings[item.index] = embedding;
    }

    if (embeddings.some((embedding) => embedding === undefined)) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_INVALID_RESPONSE",
        message: "百炼返回的数据结构不符合预期",
        status: 502,
      });
    }

    return {
      embeddings,
      model: response.model || config.model,
      dimensions: 1024,
      tokenUsage: response.usage?.total_tokens ?? null,
    };
  } catch (error: unknown) {
    throw toEmbeddingServiceError(error);
  }
}
