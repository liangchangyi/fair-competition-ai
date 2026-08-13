export const EMBEDDING_MODEL_PROVIDER = "阿里云百炼";
export const DEFAULT_EMBEDDING_MODEL = "text-embedding-v4";

/** 读取实际使用的 Embedding 模型名称（不读取 API Key） */
export function getEmbeddingModelName(): string {
  return process.env.EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL;
}
