/** 知识库管理页只读查询固定名称（禁止动态标识符）。 */
export const KNOWLEDGE_MANAGEMENT_QUERY_NAMES = {
  DOCUMENTS: "knowledge-management-documents",
  CASES: "knowledge-management-cases",
  REVIEW_RULES: "knowledge-management-review-rules",
  CHUNK_DOCUMENT_IDS: "knowledge-management-chunk-document-ids",
  DOCUMENT_CHUNK_COUNT: "knowledge-management-document-chunk-count",
} as const;

export type KnowledgeManagementQueryName =
  (typeof KNOWLEDGE_MANAGEMENT_QUERY_NAMES)[keyof typeof KNOWLEDGE_MANAGEMENT_QUERY_NAMES];

export const KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE =
  "知识库数据暂时无法加载，请稍后重试。";

export const KNOWLEDGE_CHUNK_STATS_UNAVAILABLE_MESSAGE =
  "分块统计服务暂时不可用，请稍后重试。";

export const KNOWLEDGE_EMBEDDING_STATS_UNAVAILABLE_MESSAGE =
  "Embedding统计暂时不可用，请稍后重试。";
