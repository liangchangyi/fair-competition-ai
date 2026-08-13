/** 知识库检索与 Embedding 统计只读查询固定名称（禁止动态标识符）。 */
export const KNOWLEDGE_RETRIEVAL_QUERY_NAMES = {
  MATCH_DOCUMENT_CHUNKS: "knowledge-match-document-chunks",
  EMBEDDING_TOTAL_COUNT: "knowledge-embedding-total-count",
  EMBEDDING_COMPLETED_COUNT: "knowledge-embedding-completed-count",
  EMBEDDING_PENDING_COUNT: "knowledge-embedding-pending-count",
  EMBEDDING_PROCESSING_COUNT: "knowledge-embedding-processing-count",
  EMBEDDING_FAILED_COUNT: "knowledge-embedding-failed-count",
} as const;

export type KnowledgeRetrievalQueryName =
  (typeof KNOWLEDGE_RETRIEVAL_QUERY_NAMES)[keyof typeof KNOWLEDGE_RETRIEVAL_QUERY_NAMES];

export const KNOWLEDGE_STATS_UNAVAILABLE_MESSAGE =
  "知识库统计服务暂时不可用，请稍后重试。";

export const KNOWLEDGE_RETRIEVAL_UNAVAILABLE_MESSAGE =
  "知识库检索服务暂时不可用，请稍后重试。";

export const KNOWLEDGE_NO_COMPLETED_EMBEDDINGS_MESSAGE =
  "知识库尚无可用于检索的语义向量。";

export const REVIEW_RETRIEVAL_DATA_UNAVAILABLE_MESSAGE =
  "规范检索服务暂时不可用，本次审查未生成结果，请稍后重试。";
