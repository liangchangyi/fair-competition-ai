import "server-only";

import { embedText } from "@/lib/embedding/embed-text";
import { EmbeddingServiceError } from "@/lib/embedding/errors";
import { toPgVectorLiteral } from "@/lib/embedding/vector-literal";
import { getEmbeddingGenerationStats } from "@/lib/knowledge/embedding-stats";
import { KNOWLEDGE_RETRIEVAL_QUERY_NAMES } from "@/lib/knowledge/knowledge-retrieval-query-names";
import { getValidityStatusLabel } from "@/lib/knowledge/search-utils";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import { createClient } from "@/lib/supabase/server";
import type { DocumentRow } from "@/types/database";
import type {
  KnowledgeSearchFilterOptions,
  KnowledgeSearchFilters,
  KnowledgeSearchResult,
  KnowledgeSearchSuccessResponse,
} from "@/types/knowledge-search";
import {
  DEFAULT_MATCH_COUNT,
  DEFAULT_MIN_SIMILARITY,
  MAX_QUERY_LENGTH,
  MIN_QUERY_LENGTH,
} from "@/types/knowledge-search";

const VALIDITY_VALUES = new Set<string>([
  "effective",
  "repealed",
  "pending_verification",
  "historical",
]);

export class KnowledgeSearchServiceError extends Error {
  readonly code:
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
  readonly status: number;
  readonly rpcCode?: string;
  readonly embeddingError?: EmbeddingServiceError;

  constructor(
    code: KnowledgeSearchServiceError["code"],
    message: string,
    status: number,
    rpcCode?: string,
    options?: { embeddingError?: EmbeddingServiceError },
  ) {
    super(message);
    this.name = "KnowledgeSearchServiceError";
    this.code = code;
    this.status = status;
    this.rpcCode = rpcCode;
    this.embeddingError = options?.embeddingError;
  }
}

type MatchDocumentChunkRow = {
  chunk_id: string;
  document_id: string;
  chunk_index: number;
  section_title: string | null;
  section_path: string | null;
  article_number: string | null;
  paragraph_number: string | null;
  content: string;
  source_page_start: number | null;
  source_page_end: number | null;
  similarity: number;
  document_title: string;
  document_type: string | null;
  issuing_authority: string | null;
  validity_status: string | null;
  publish_date: string | null;
  effective_date: string | null;
  source_url: string | null;
};

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function validateQuery(query: string, maxQueryLength: number): string {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_QUERY_EMPTY",
      "请输入需要检索的问题",
      400,
    );
  }
  if (trimmed.length < MIN_QUERY_LENGTH) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_QUERY_TOO_SHORT",
      "检索问题过短",
      400,
    );
  }
  if (trimmed.length > maxQueryLength) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_QUERY_TOO_LONG",
      `检索问题不能超过${maxQueryLength}个字符`,
      400,
    );
  }
  return trimmed;
}

function validateMatchCount(value: number | undefined): number {
  const matchCount = value ?? DEFAULT_MATCH_COUNT;
  if (!Number.isInteger(matchCount) || matchCount < 1 || matchCount > 20) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_INVALID_FILTER",
      "检索数量必须为1至20之间的整数",
      400,
    );
  }
  return matchCount;
}

function validateMinSimilarity(value: number | undefined): number {
  const minSimilarity = value ?? DEFAULT_MIN_SIMILARITY;
  if (
    typeof minSimilarity !== "number" ||
    !Number.isFinite(minSimilarity) ||
    minSimilarity < 0 ||
    minSimilarity > 1
  ) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_INVALID_FILTER",
      "最低相似度必须为0至1之间的数值",
      400,
    );
  }
  return minSimilarity;
}

function validateFilters(filters: KnowledgeSearchFilters | undefined): {
  documentId: string | null;
  documentType: string | null;
  validityStatus: string | null;
  includeRepealed: boolean;
} {
  const documentId = filters?.documentId?.trim() || null;
  if (documentId && !isUuid(documentId)) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_INVALID_FILTER",
      "指定文档筛选条件无效",
      400,
    );
  }

  const documentType = filters?.documentType?.trim() || null;
  const validityStatus = filters?.validityStatus?.trim() || null;
  if (validityStatus && !VALIDITY_VALUES.has(validityStatus)) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_INVALID_FILTER",
      "效力状态筛选条件无效",
      400,
    );
  }

  return {
    documentId,
    documentType,
    validityStatus,
    includeRepealed: filters?.includeRepealed === true,
  };
}

function mapRow(row: MatchDocumentChunkRow): KnowledgeSearchResult {
  return {
    chunkId: row.chunk_id,
    documentId: row.document_id,
    chunkIndex: row.chunk_index,
    documentTitle: row.document_title,
    documentType: row.document_type,
    issuingAuthority: row.issuing_authority,
    validityStatus: row.validity_status,
    sectionTitle: row.section_title,
    sectionPath: row.section_path,
    articleNumber: row.article_number,
    paragraphNumber: row.paragraph_number,
    content: row.content,
    similarity: row.similarity,
    sourcePageStart: row.source_page_start,
    sourcePageEnd: row.source_page_end,
    sourceUrl: row.source_url,
    publishDate: row.publish_date,
    effectiveDate: row.effective_date,
  };
}

function isMatchRow(value: unknown): value is MatchDocumentChunkRow {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const row = value as Record<string, unknown>;
  return (
    typeof row.chunk_id === "string" &&
    typeof row.document_id === "string" &&
    typeof row.chunk_index === "number" &&
    typeof row.content === "string" &&
    typeof row.similarity === "number" &&
    typeof row.document_title === "string"
  );
}

function mapDatabaseError(error: { code?: string; message?: string }): KnowledgeSearchServiceError {
  if (error.code === "42501") {
    return new KnowledgeSearchServiceError(
      "SEARCH_PERMISSION_DENIED",
      "当前账号无权检索知识库",
      403,
      error.code,
    );
  }

  if (
    error.code === "42883" ||
    error.message?.includes("match_document_chunks")
  ) {
    return new KnowledgeSearchServiceError(
      "SEARCH_FUNCTION_MISSING",
      "语义检索函数尚未部署，请先执行数据库迁移",
      503,
      error.code,
    );
  }

  return new KnowledgeSearchServiceError(
    "SEARCH_DATABASE_FAILED",
    "知识库检索服务暂时不可用，请稍后重试",
    503,
    error.code,
  );
}

export async function searchKnowledgeChunks(input: {
  query: string;
  matchCount?: number;
  minSimilarity?: number;
  filters?: KnowledgeSearchFilters;
  maxQueryLength?: number;
}): Promise<KnowledgeSearchSuccessResponse> {
  const maxQueryLength = input.maxQueryLength ?? MAX_QUERY_LENGTH;
  const query = validateQuery(input.query, maxQueryLength);
  const matchCount = validateMatchCount(input.matchCount);
  const minSimilarity = validateMinSimilarity(input.minSimilarity);
  const filters = validateFilters(input.filters);

  let embeddingResult;
  try {
    embeddingResult = await embedText({
      text: query,
      purpose: "query",
    });
  } catch (error: unknown) {
    if (error instanceof EmbeddingServiceError) {
      throw new KnowledgeSearchServiceError(
        "SEARCH_EMBEDDING_FAILED",
        "查询向量生成失败，请检查Embedding服务配置",
        error.status,
        undefined,
        { embeddingError: error },
      );
    }
    throw new KnowledgeSearchServiceError(
      "SEARCH_EMBEDDING_FAILED",
      "查询向量生成失败，请检查Embedding服务配置",
      502,
    );
  }

  if (embeddingResult.dimensions !== 1024 || embeddingResult.embedding.length !== 1024) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_EMBEDDING_FAILED",
      "查询向量维度不正确",
      502,
    );
  }

  const queryVectorLiteral = toPgVectorLiteral(embeddingResult.embedding);

  const supabase = await createClient();
  let rpcResult;
  try {
    rpcResult = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.MATCH_DOCUMENT_CHUNKS,
      query: (signal) =>
        supabase
          .rpc("match_document_chunks", {
            p_query_embedding: queryVectorLiteral,
            p_match_count: matchCount,
            p_min_similarity: minSimilarity,
            p_document_id: filters.documentId,
            p_document_type: filters.documentType,
            p_validity_status: filters.validityStatus,
            p_include_repealed: filters.includeRepealed,
          })
          .retry(false)
          .abortSignal(signal),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      throw new KnowledgeSearchServiceError(
        "SEARCH_DATABASE_FAILED",
        "知识库检索服务暂时不可用，请稍后重试",
        503,
      );
    }
    throw error;
  }

  if (rpcResult.error) {
    throw mapDatabaseError(rpcResult.error);
  }

  const data = rpcResult.data;

  if (!Array.isArray(data)) {
    throw new KnowledgeSearchServiceError(
      "SEARCH_INVALID_RESPONSE",
      "知识库返回的数据结构不符合预期",
      502,
    );
  }

  const results: KnowledgeSearchResult[] = [];
  for (const row of data) {
    if (!isMatchRow(row)) {
      throw new KnowledgeSearchServiceError(
        "SEARCH_INVALID_RESPONSE",
        "知识库返回的数据结构不符合预期",
        502,
      );
    }
    results.push(mapRow(row));
  }

  return {
    ok: true,
    results,
    meta: {
      resultCount: results.length,
      matchCount,
      minSimilarity,
      embeddingModel: "text-embedding-v4",
      embeddingDimensions: 1024,
      searchedAt: new Date().toISOString(),
    },
  };
}

export async function getKnowledgeSearchFilterOptions(): Promise<KnowledgeSearchFilterOptions> {
  const supabase = await createClient();
  const [documentsResult, stats] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, document_type, validity_status")
      .order("title", { ascending: true }),
    getEmbeddingGenerationStats(),
  ]);

  const documents: KnowledgeSearchFilterOptions["documents"] = [];
  const documentTypeSet = new Set<string>();

  if (documentsResult.data) {
    for (const row of documentsResult.data as Pick<
      DocumentRow,
      "id" | "title" | "document_type" | "validity_status"
    >[]) {
      documents.push({ id: row.id, title: row.title });
      if (row.document_type.trim()) {
        documentTypeSet.add(row.document_type);
      }
    }
  }

  const validityStatuses = (
    ["effective", "repealed", "pending_verification", "historical"] as const
  ).map((value) => ({
    value,
    label: getValidityStatusLabel(value),
  }));

  return {
    documents,
    documentTypes: [...documentTypeSet].sort((a, b) => a.localeCompare(b, "zh-CN")),
    validityStatuses,
    // 统计不可用时用 -1，避免页面把 DB 失败当成「无可用向量」
    completedChunkCount: stats.ok ? stats.stats.completed : -1,
  };
}
