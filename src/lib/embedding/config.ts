import "server-only";

import { EmbeddingServiceError } from "@/lib/embedding/errors";
import { getEmbeddingModelName } from "@/lib/embedding/model-identity";

export type EmbeddingConfig = Readonly<{
  apiKey: string;
  baseURL: string;
  model: string;
  dimensions: 1024;
}>;

function requireEnv(name: "DASHSCOPE_API_KEY" | "DASHSCOPE_BASE_URL"): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_CONFIG_MISSING",
      message: `缺少环境变量：${name}`,
      status: 500,
      stage: "config",
    });
  }
  return value;
}

export { EMBEDDING_MODEL_PROVIDER, getEmbeddingModelName } from "@/lib/embedding/model-identity";

export function getEmbeddingConfig(): EmbeddingConfig {
  const apiKey = requireEnv("DASHSCOPE_API_KEY");
  const baseURL = requireEnv("DASHSCOPE_BASE_URL");
  const model = getEmbeddingModelName();
  const dimensionsRaw = process.env.EMBEDDING_DIMENSIONS?.trim() || "1024";
  const dimensions = Number(dimensionsRaw);

  if (baseURL.includes("/embeddings")) {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_CONFIG_MISSING",
      message: "DASHSCOPE_BASE_URL不得包含/embeddings",
      status: 500,
      stage: "config",
    });
  }

  if (model !== "text-embedding-v4") {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_CONFIG_MISSING",
      message: "EMBEDDING_MODEL必须为text-embedding-v4",
      status: 500,
      stage: "config",
    });
  }

  if (!Number.isInteger(dimensions) || dimensions <= 0 || dimensions !== 1024) {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_CONFIG_MISSING",
      message: "EMBEDDING_DIMENSIONS必须为1024",
      status: 500,
      stage: "config",
    });
  }

  return Object.freeze({
    apiKey,
    baseURL,
    model,
    dimensions: 1024,
  });
}
