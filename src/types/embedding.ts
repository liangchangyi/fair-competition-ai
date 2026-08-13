export type EmbeddingPurpose = "document" | "query";

export type EmbeddingDiagnosticStage =
  | "config"
  | "client"
  | "request"
  | "response"
  | "validation";

export type BaseUrlMode =
  | "workspace-beijing"
  | "public-beijing"
  | "invalid"
  | "unknown";

export type EmbeddingErrorCode =
  | "EMBEDDING_CONFIG_MISSING"
  | "EMBEDDING_BAD_REQUEST"
  | "EMBEDDING_UNAUTHORIZED"
  | "EMBEDDING_ACCESS_DENIED"
  | "EMBEDDING_SERVICE_NOT_ENABLED"
  | "EMBEDDING_MODEL_ACCESS_DENIED"
  | "EMBEDDING_RATE_LIMITED"
  | "EMBEDDING_QUOTA_EXCEEDED"
  | "EMBEDDING_MODEL_NOT_FOUND"
  | "EMBEDDING_DNS_ERROR"
  | "EMBEDDING_CONNECTION_REFUSED"
  | "EMBEDDING_TIMEOUT"
  | "EMBEDDING_TLS_ERROR"
  | "EMBEDDING_NETWORK_ERROR"
  | "EMBEDDING_INVALID_RESPONSE"
  | "EMBEDDING_DIMENSION_MISMATCH"
  | "EMBEDDING_PROVIDER_ERROR"
  | "EMBEDDING_SDK_ERROR"
  | "EMBEDDING_TEXT_TOO_LONG"
  | "EMBEDDING_TEXT_INVALID"
  | "EMBEDDING_UNKNOWN_ERROR";

export type EmbeddingResult = {
  embedding: number[];
  model: string;
  dimensions: 1024;
  tokenUsage: number | null;
};

export type EmbeddingHealthSuccess = {
  connected: true;
  provider: "阿里云百炼";
  model: string;
  dimensions: 1024;
  checkedAt: string;
  baseUrlMode: BaseUrlMode;
};

export type EmbeddingHealthFailure = {
  connected: false;
  provider: "阿里云百炼";
  model: string;
  dimensions: 1024;
  code: EmbeddingErrorCode;
  message: string;
  stage: EmbeddingDiagnosticStage;
  baseUrlMode: BaseUrlMode;
  errorName?: string;
  providerStatus?: number;
  providerCode?: string;
  providerType?: string;
  networkCode?: string;
  requestId?: string;
};

export type EmbeddingHealthResult = EmbeddingHealthSuccess | EmbeddingHealthFailure;
