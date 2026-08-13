import type {
  DocumentChunkMetadata,
  EmbeddingStatus,
} from "@/types/database";

export type LegalDocumentFrontMatter = {
  title?: string;
  document_type?: string;
  issuing_authority?: string;
  validity_status?: string;
  publish_date?: string;
  effective_date?: string;
  source_url?: string;
  /** 未识别为标准字段的键值，仅作预览展示 */
  extras: Record<string, string>;
};

export type DocumentChunkLocation = {
  sectionTitle: string | null;
  sectionPath: string | null;
  articleNumber: string | null;
  paragraphNumber: string | null;
  sourcePageStart: number | null;
  sourcePageEnd: number | null;
};

export type DocumentChunkDraft = {
  chunkIndex: number;
  sectionTitle: string | null;
  sectionPath: string | null;
  articleNumber: string | null;
  paragraphNumber: string | null;
  content: string;
  contentHash: string;
  sourcePageStart: number | null;
  sourcePageEnd: number | null;
  tokenCount: number | null;
  metadata: DocumentChunkMetadata;
  warningMessages: string[];
};

export type DocumentChunkInsert = {
  documentId: string;
  chunkIndex: number;
  sectionTitle: string | null;
  sectionPath: string | null;
  articleNumber: string | null;
  paragraphNumber: string | null;
  content: string;
  contentHash: string;
  sourcePageStart: number | null;
  sourcePageEnd: number | null;
  tokenCount: number | null;
  embeddingStatus?: EmbeddingStatus;
  metadata?: DocumentChunkMetadata;
};

export type ChunkingWarning = {
  code: string;
  message: string;
  chunkIndex?: number;
};

export type ChunkingErrorCode =
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_TYPE"
  | "EMPTY_CONTENT"
  | "NO_TARGET_DOCUMENT"
  | "HASH_FAILED"
  | "INVALID_CHUNK_INDEX"
  | "INVALID_LOCATION"
  | "DUPLICATE_CHUNK_INDEX"
  | "DUPLICATE_CONTENT_HASH"
  | "UNKNOWN";

export type ChunkingError = {
  code: ChunkingErrorCode;
  message: string;
  chunkIndex?: number;
};

export type ParseLegalMarkdownInput = {
  fileName: string;
  rawText: string;
  targetDocumentTitle?: string | null;
};

export type ChunkingSuccess = {
  ok: true;
  frontMatter: LegalDocumentFrontMatter | null;
  hasFrontMatter: boolean;
  bodyText: string;
  originalCharCount: number;
  normalizedCharCount: number;
  sectionCount: number;
  articleCount: number;
  chunks: DocumentChunkDraft[];
  warnings: ChunkingWarning[];
  errors: ChunkingError[];
};

export type ChunkingFailure = {
  ok: false;
  frontMatter: LegalDocumentFrontMatter | null;
  hasFrontMatter: boolean;
  bodyText: string;
  originalCharCount: number;
  normalizedCharCount: number;
  sectionCount: number;
  articleCount: number;
  chunks: DocumentChunkDraft[];
  warnings: ChunkingWarning[];
  errors: ChunkingError[];
};

export type ChunkingResult = ChunkingSuccess | ChunkingFailure;

export type KnowledgeImportPermission = {
  authenticated: boolean;
  canImport: boolean;
};

export type ImportChunkPayload = {
  chunkIndex: number;
  sectionTitle: string | null;
  sectionPath: string | null;
  articleNumber: string | null;
  paragraphNumber: string | null;
  content: string;
  /** 浏览器预览哈希，仅用于一致性核对；数据库写入使用服务端重算结果 */
  previewContentHash: string;
  sourcePageStart: number | null;
  sourcePageEnd: number | null;
  tokenCount: number | null;
  metadata: DocumentChunkMetadata;
};

export type ImportDocumentChunksInput = {
  documentId: string;
  chunks: ImportChunkPayload[];
};

export type ImportDocumentChunksErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "KNOWLEDGE_ADMIN_REQUIRED"
  | "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE"
  | "AUTH_SESSION_ERROR"
  | "INVALID_DOCUMENT_ID"
  | "DOCUMENT_NOT_FOUND"
  | "NO_CHUNKS"
  | "TOO_MANY_CHUNKS"
  | "CONTENT_TOO_LONG"
  | "TOTAL_CONTENT_TOO_LARGE"
  | "INVALID_CHUNK_INDEX"
  | "EMPTY_CONTENT"
  | "HASH_MISMATCH"
  | "DUPLICATE_INDEX"
  | "DUPLICATE_CONTENT"
  | "PERMISSION_DENIED"
  | "DATABASE_UNAVAILABLE"
  | "UNKNOWN";

export type ImportDocumentChunksError = {
  ok: false;
  code: ImportDocumentChunksErrorCode;
  message: string;
  duplicateChunkIndexes?: number[];
};

export type ImportDocumentChunksSuccess = {
  ok: true;
  documentTitle: string;
  insertedCount: number;
  firstChunkIndex: number;
  lastChunkIndex: number;
  embeddingStatus: "pending";
  documentChunkCount: number;
};

export type ImportDocumentChunksResult =
  | ImportDocumentChunksSuccess
  | ImportDocumentChunksError;
