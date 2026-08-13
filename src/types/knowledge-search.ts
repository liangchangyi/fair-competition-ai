export type KnowledgeSearchFilters = {
  documentId?: string;
  documentType?: string;
  validityStatus?: string;
  includeRepealed?: boolean;
};

export type KnowledgeSearchRequest = {
  query: string;
  matchCount?: number;
  minSimilarity?: number;
  filters?: KnowledgeSearchFilters;
};

export type KnowledgeSearchResult = {
  chunkId: string;
  documentId: string;
  chunkIndex: number;
  documentTitle: string;
  documentType: string | null;
  issuingAuthority: string | null;
  validityStatus: string | null;
  sectionTitle: string | null;
  sectionPath: string | null;
  articleNumber: string | null;
  paragraphNumber: string | null;
  content: string;
  similarity: number;
  sourcePageStart: number | null;
  sourcePageEnd: number | null;
  sourceUrl: string | null;
  publishDate: string | null;
  effectiveDate: string | null;
};

export type KnowledgeSearchMeta = {
  resultCount: number;
  matchCount: number;
  minSimilarity: number;
  embeddingModel: "text-embedding-v4";
  embeddingDimensions: 1024;
  searchedAt: string;
};

export type KnowledgeSearchSuccessResponse = {
  ok: true;
  results: KnowledgeSearchResult[];
  meta: KnowledgeSearchMeta;
};

export type KnowledgeSearchErrorCode =
  | "SEARCH_UNAUTHENTICATED"
  | "SEARCH_QUERY_EMPTY"
  | "SEARCH_QUERY_TOO_SHORT"
  | "SEARCH_QUERY_TOO_LONG"
  | "SEARCH_INVALID_FILTER"
  | "SEARCH_EMBEDDING_FAILED"
  | "SEARCH_DATABASE_FAILED"
  | "SEARCH_FUNCTION_MISSING"
  | "SEARCH_PERMISSION_DENIED"
  | "SEARCH_INVALID_RESPONSE"
  | "SEARCH_UNKNOWN_ERROR";

export type KnowledgeSearchError = {
  ok: false;
  code: KnowledgeSearchErrorCode;
  message: string;
};

export type KnowledgeSearchResponse =
  | KnowledgeSearchSuccessResponse
  | KnowledgeSearchError;

export type KnowledgeSearchFilterOption = {
  id: string;
  title: string;
};

export type KnowledgeSearchFilterOptions = {
  documents: KnowledgeSearchFilterOption[];
  documentTypes: string[];
  validityStatuses: Array<{
    value: string;
    label: string;
  }>;
  completedChunkCount: number;
};

export const KNOWLEDGE_SEARCH_MATCH_COUNT_OPTIONS = [5, 8, 10, 15, 20] as const;

export const KNOWLEDGE_SEARCH_SIMILARITY_OPTIONS = [
  0.3, 0.4, 0.45, 0.5, 0.6, 0.7,
] as const;

export const DEFAULT_MATCH_COUNT = 8;
export const DEFAULT_MIN_SIMILARITY = 0.45;

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 1000;
