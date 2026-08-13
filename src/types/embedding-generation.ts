import type { EmbeddingErrorCode } from "@/types/embedding";

export type EmbeddingBatchInput = {
  texts: string[];
  purpose: "document";
};

export type EmbeddingBatchResult = {
  embeddings: number[][];
  model: string;
  dimensions: 1024;
  tokenUsage: number | null;
};

export type EmbeddingGenerationStats = {
  total: number;
  pending: number;
  processing: number;
  completed: number;
  failed: number;
};

export type EmbeddingGenerationProgress = {
  batchesProcessed: number;
  completedChunks: number;
  remainingChunks: number;
  lastBatchClaimed: number;
  lastBatchCompleted: number;
  lastBatchFailed: number;
};

export type EmbeddingGenerationSuccessResponse = {
  ok: true;
  claimedCount: number;
  completedCount: number;
  failedCount: number;
  remainingPending: number;
  remainingFailed: number;
  model: "text-embedding-v4";
  dimensions: 1024;
};

export type EmbeddingGenerationErrorResponse = {
  ok: false;
  code:
    | EmbeddingErrorCode
    | "FORBIDDEN"
    | "KNOWLEDGE_ADMIN_REQUIRED"
    | "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE"
    | "AUTH_SESSION_ERROR"
    | "UNAUTHENTICATED"
    | "INVALID_REQUEST";
  message: string;
  claimedCount: number;
  failedCount: number;
  remainingPending: number;
  remainingFailed: number;
};

export type EmbeddingGenerationApiResponse =
  | EmbeddingGenerationSuccessResponse
  | EmbeddingGenerationErrorResponse;

export type ClaimedDocumentChunk = {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  embedding_attempt_count: number;
};

export type EmbeddingCompletePayloadItem = {
  id: string;
  embedding: string;
  model: "text-embedding-v4";
  dimensions: 1024;
};

export type EmbeddingGenerationError = {
  code: EmbeddingErrorCode | "EMBEDDING_TEXT_INVALID" | "EMBEDDING_TEXT_TOO_LONG";
  message: string;
};
