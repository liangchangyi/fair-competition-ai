import "server-only";

import { createEmbeddingClient } from "@/lib/embedding/client";
import { getEmbeddingConfig } from "@/lib/embedding/config";
import {
  EmbeddingServiceError,
  toEmbeddingServiceError,
} from "@/lib/embedding/errors";
import type {
  EmbeddingPurpose,
  EmbeddingResult,
} from "@/types/embedding";

const MAX_TEXT_LENGTH = 10_000;

export async function embedText(input: {
  text: string;
  purpose: EmbeddingPurpose;
}): Promise<EmbeddingResult> {
  const text = input.text.trim();
  if (!text) {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_INVALID_RESPONSE",
      message: "Embedding文本不能为空",
      status: 400,
    });
  }

  if (text.length > MAX_TEXT_LENGTH) {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_INVALID_RESPONSE",
      message: "Embedding文本不得超过10000个字符",
      status: 400,
    });
  }

  try {
    const config = getEmbeddingConfig();
    const client = createEmbeddingClient();
    const response = await client.embeddings.create({
      model: config.model,
      input: text,
      dimensions: config.dimensions,
      encoding_format: "float",
    });
    const embedding = response.data[0]?.embedding;

    if (
      !Array.isArray(embedding) ||
      !embedding.every((value) => typeof value === "number" && Number.isFinite(value))
    ) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_INVALID_RESPONSE",
        message: "Embedding返回格式不正确",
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

    return {
      embedding,
      model: response.model || config.model,
      dimensions: 1024,
      tokenUsage: response.usage?.total_tokens ?? null,
    };
  } catch (error: unknown) {
    throw toEmbeddingServiceError(error);
  }
}
