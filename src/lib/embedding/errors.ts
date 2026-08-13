import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
} from "openai";
import type {
  BaseUrlMode,
  EmbeddingDiagnosticStage,
  EmbeddingErrorCode,
} from "@/types/embedding";
import { ExternalRequestTimeoutError } from "@/lib/http/fetch-with-timeout";

const ALLOWED_ERROR_NAMES = new Set([
  "APIError",
  "AuthenticationError",
  "BadRequestError",
  "PermissionDeniedError",
  "NotFoundError",
  "RateLimitError",
  "InternalServerError",
  "APIConnectionError",
  "APIConnectionTimeoutError",
  "EmbeddingServiceError",
  "TypeError",
  "SyntaxError",
]);

const TLS_NETWORK_CODES = new Set([
  "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
]);

export type EmbeddingSafeErrorDetails = {
  code: EmbeddingErrorCode;
  message: string;
  status: number;
  stage?: EmbeddingDiagnosticStage;
  baseUrlMode?: BaseUrlMode;
  errorName?: string;
  providerStatus?: number;
  providerCode?: string;
  providerType?: string;
  networkCode?: string;
  requestId?: string;
};

export class EmbeddingServiceError extends Error {
  readonly code: EmbeddingErrorCode;
  readonly status: number;
  readonly stage?: EmbeddingDiagnosticStage;
  readonly baseUrlMode?: BaseUrlMode;
  readonly errorName?: string;
  readonly providerStatus?: number;
  readonly providerCode?: string;
  readonly providerType?: string;
  readonly networkCode?: string;
  readonly requestId?: string;

  constructor(details: EmbeddingSafeErrorDetails) {
    super(details.message);
    this.name = "EmbeddingServiceError";
    this.code = details.code;
    this.status = details.status;
    this.stage = details.stage;
    this.baseUrlMode = details.baseUrlMode;
    this.errorName = details.errorName;
    this.providerStatus = details.providerStatus;
    this.providerCode = details.providerCode;
    this.providerType = details.providerType;
    this.networkCode = details.networkCode;
    this.requestId = details.requestId;
  }

  toHealthFailure(
    baseUrlMode: BaseUrlMode,
    stage: EmbeddingDiagnosticStage,
  ): EmbeddingSafeErrorDetails & { stage: EmbeddingDiagnosticStage; baseUrlMode: BaseUrlMode } {
    return {
      code: this.code,
      message: this.message,
      status: this.status,
      stage: this.stage ?? stage,
      baseUrlMode: this.baseUrlMode ?? baseUrlMode,
      ...(this.errorName ? { errorName: this.errorName } : {}),
      ...(this.providerStatus !== undefined ? { providerStatus: this.providerStatus } : {}),
      ...(this.providerCode ? { providerCode: this.providerCode } : {}),
      ...(this.providerType ? { providerType: this.providerType } : {}),
      ...(this.networkCode ? { networkCode: this.networkCode } : {}),
      ...(this.requestId ? { requestId: this.requestId } : {}),
    };
  }
}


function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function safeErrorName(error: unknown): string | undefined {
  if (!isRecord(error) || typeof error.name !== "string") {
    return undefined;
  }
  return ALLOWED_ERROR_NAMES.has(error.name) ? error.name : undefined;
}

function safeProviderCode(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= 128
    ? value
    : undefined;
}

function safeProviderType(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= 128
    ? value
    : undefined;
}

function safeRequestId(error: unknown): string | undefined {
  if (!isRecord(error)) {
    return undefined;
  }

  const direct =
    typeof error.requestID === "string"
      ? error.requestID
      : typeof error.request_id === "string"
        ? error.request_id
        : undefined;

  if (direct && direct.length > 0 && direct.length <= 128) {
    return direct;
  }

  return undefined;
}

function safeProviderStatus(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) ? value : undefined;
}

function extractNetworkCode(error: unknown): string | undefined {
  const queue: unknown[] = [error];
  const seen = new Set<unknown>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || seen.has(current)) {
      continue;
    }
    seen.add(current);

    if (!isRecord(current)) {
      continue;
    }

    if (typeof current.code === "string" && current.code.length > 0) {
      return current.code;
    }

    if ("cause" in current && current.cause) {
      queue.push(current.cause);
    }

    if ("error" in current && current.error) {
      queue.push(current.error);
    }
  }

  return undefined;
}

function extractApiErrorFields(error: APIError): {
  errorName?: string;
  providerStatus?: number;
  providerCode?: string;
  providerType?: string;
  requestId?: string;
} {
  return {
    errorName: safeErrorName(error),
    providerStatus: safeProviderStatus(error.status),
    providerCode: safeProviderCode(error.code),
    providerType: safeProviderType(error.type),
    requestId: safeRequestId(error),
  };
}

function messageForCode(code: EmbeddingErrorCode): string {
  switch (code) {
    case "EMBEDDING_CONFIG_MISSING":
      return "Embedding环境变量配置不完整或格式不正确";
    case "EMBEDDING_BAD_REQUEST":
      return "百炼拒绝了当前请求参数";
    case "EMBEDDING_UNAUTHORIZED":
      return "百炼API Key无效，或API Key与服务地域不匹配";
    case "EMBEDDING_ACCESS_DENIED":
      return "当前API Key或业务空间没有模型调用权限";
    case "EMBEDDING_SERVICE_NOT_ENABLED":
      return "当前阿里云账号尚未开通百炼模型服务";
    case "EMBEDDING_MODEL_ACCESS_DENIED":
      return "当前API Key所在业务空间无权调用text-embedding-v4";
    case "EMBEDDING_RATE_LIMITED":
      return "Embedding请求过于频繁，请稍后重试";
    case "EMBEDDING_QUOTA_EXCEEDED":
      return "百炼账户额度不足或账号存在欠费";
    case "EMBEDDING_MODEL_NOT_FOUND":
      return "当前地域或业务空间未找到text-embedding-v4";
    case "EMBEDDING_DNS_ERROR":
      return "无法解析百炼服务域名，请检查Base URL";
    case "EMBEDDING_CONNECTION_REFUSED":
      return "百炼服务器拒绝连接";
    case "EMBEDDING_TIMEOUT":
      return "连接百炼服务超时";
    case "EMBEDDING_TLS_ERROR":
      return "与百炼建立安全连接失败";
    case "EMBEDDING_NETWORK_ERROR":
      return "无法连接阿里云百炼，请检查网络和服务地址";
    case "EMBEDDING_INVALID_RESPONSE":
      return "百炼返回的数据结构不符合预期";
    case "EMBEDDING_DIMENSION_MISMATCH":
      return "Embedding返回维度不正确";
    case "EMBEDDING_PROVIDER_ERROR":
      return "百炼服务暂时异常";
    case "EMBEDDING_SDK_ERROR":
      return "百炼接口可访问，但OpenAI SDK调用失败";
    case "EMBEDDING_TEXT_TOO_LONG":
      return "切片正文超过8000字符，无法生成向量";
    case "EMBEDDING_TEXT_INVALID":
      return "切片正文为空或格式无效，无法生成向量";
    case "EMBEDDING_UNKNOWN_ERROR":
      return "出现尚未识别的本地异常";
  }
}

function mapNetworkCode(networkCode: string | undefined): EmbeddingErrorCode {
  switch (networkCode) {
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return "EMBEDDING_DNS_ERROR";
    case "ECONNREFUSED":
      return "EMBEDDING_CONNECTION_REFUSED";
    case "ETIMEDOUT":
    case "UND_ERR_CONNECT_TIMEOUT":
    case "ESOCKETTIMEDOUT":
      return "EMBEDDING_TIMEOUT";
    default:
      if (networkCode && TLS_NETWORK_CODES.has(networkCode)) {
        return "EMBEDDING_TLS_ERROR";
      }
      return "EMBEDDING_NETWORK_ERROR";
  }
}

function mapHttpStatus(
  status: number | undefined,
  safeText: string,
): EmbeddingErrorCode {
  if (status === 400) {
    return "EMBEDDING_BAD_REQUEST";
  }
  if (status === 401) {
    return "EMBEDDING_UNAUTHORIZED";
  }
  if (status === 403) {
    if (
      /(not enabled|not open|not activated|service.*disabled|服务未开通|未开通)/u.test(
        safeText,
      )
    ) {
      return "EMBEDDING_SERVICE_NOT_ENABLED";
    }
    if (/(model.*access|model.*permission|无权调用)/u.test(safeText)) {
      return "EMBEDDING_MODEL_ACCESS_DENIED";
    }
    return "EMBEDDING_ACCESS_DENIED";
  }
  if (status === 404) {
    return "EMBEDDING_MODEL_NOT_FOUND";
  }
  if (status === 408) {
    return "EMBEDDING_TIMEOUT";
  }
  if (status === 429) {
    return "EMBEDDING_RATE_LIMITED";
  }
  if (
    status === 402 ||
    /(quota|balance|arrears|insufficient|欠费|余额不足|额度不足)/u.test(safeText)
  ) {
    return "EMBEDDING_QUOTA_EXCEEDED";
  }
  if (status !== undefined && status >= 500 && status <= 599) {
    return "EMBEDDING_PROVIDER_ERROR";
  }
  return "EMBEDDING_UNKNOWN_ERROR";
}

function httpStatusForCode(code: EmbeddingErrorCode, providerStatus?: number): number {
  switch (code) {
    case "EMBEDDING_CONFIG_MISSING":
      return 500;
    case "EMBEDDING_BAD_REQUEST":
      return 400;
    case "EMBEDDING_UNAUTHORIZED":
      return 401;
    case "EMBEDDING_ACCESS_DENIED":
    case "EMBEDDING_SERVICE_NOT_ENABLED":
    case "EMBEDDING_MODEL_ACCESS_DENIED":
      return 403;
    case "EMBEDDING_RATE_LIMITED":
      return 429;
    case "EMBEDDING_QUOTA_EXCEEDED":
      return providerStatus ?? 402;
    case "EMBEDDING_MODEL_NOT_FOUND":
      return 404;
    case "EMBEDDING_DNS_ERROR":
    case "EMBEDDING_CONNECTION_REFUSED":
    case "EMBEDDING_TIMEOUT":
    case "EMBEDDING_TLS_ERROR":
    case "EMBEDDING_NETWORK_ERROR":
      return 503;
    case "EMBEDDING_INVALID_RESPONSE":
    case "EMBEDDING_DIMENSION_MISMATCH":
      return 502;
    case "EMBEDDING_PROVIDER_ERROR":
      return providerStatus ?? 502;
    case "EMBEDDING_SDK_ERROR":
      return 502;
    case "EMBEDDING_TEXT_TOO_LONG":
    case "EMBEDDING_TEXT_INVALID":
      return 400;
    case "EMBEDDING_UNKNOWN_ERROR":
      return 500;
  }
}

function fromApiError(
  error: APIError,
  stage?: EmbeddingDiagnosticStage,
  baseUrlMode?: BaseUrlMode,
): EmbeddingServiceError {
  const fields = extractApiErrorFields(error);
  const status = fields.providerStatus ?? 502;
  const safeText = error.message.toLowerCase();
  const code = mapHttpStatus(status, safeText);

  return new EmbeddingServiceError({
    code,
    message: messageForCode(code),
    status: httpStatusForCode(code, status),
    stage,
    baseUrlMode,
    ...fields,
  });
}

function fromConnectionError(
  error: APIConnectionError | APIConnectionTimeoutError,
  stage?: EmbeddingDiagnosticStage,
  baseUrlMode?: BaseUrlMode,
): EmbeddingServiceError {
  const networkCode = extractNetworkCode(error);
  const code =
    error instanceof APIConnectionTimeoutError
      ? "EMBEDDING_TIMEOUT"
      : mapNetworkCode(networkCode);

  return new EmbeddingServiceError({
    code,
    message: messageForCode(code),
    status: httpStatusForCode(code),
    stage,
    baseUrlMode,
    errorName: safeErrorName(error),
    networkCode,
  });
}

export function toEmbeddingServiceError(
  error: unknown,
  options?: {
    stage?: EmbeddingDiagnosticStage;
    baseUrlMode?: BaseUrlMode;
  },
): EmbeddingServiceError {
  if (error instanceof ExternalRequestTimeoutError) {
    return new EmbeddingServiceError({
      code: "EMBEDDING_TIMEOUT",
      message: messageForCode("EMBEDDING_TIMEOUT"),
      status: httpStatusForCode("EMBEDDING_TIMEOUT"),
      stage: options?.stage,
      baseUrlMode: options?.baseUrlMode,
      errorName: "ExternalRequestTimeoutError",
    });
  }

  if (error instanceof EmbeddingServiceError) {
    if (options?.stage && !error.stage) {
      return new EmbeddingServiceError({
        code: error.code,
        message: error.message,
        status: error.status,
        stage: options.stage,
        baseUrlMode: options.baseUrlMode ?? error.baseUrlMode,
        errorName: error.errorName,
        providerStatus: error.providerStatus,
        providerCode: error.providerCode,
        providerType: error.providerType,
        networkCode: error.networkCode,
        requestId: error.requestId,
      });
    }
    return error;
  }

  const stage = options?.stage;
  const baseUrlMode = options?.baseUrlMode;

  if (error instanceof AuthenticationError) {
    return fromApiError(error, stage, baseUrlMode);
  }

  if (error instanceof BadRequestError) {
    return fromApiError(error, stage, baseUrlMode);
  }

  if (error instanceof PermissionDeniedError) {
    return fromApiError(error, stage, baseUrlMode);
  }

  if (error instanceof NotFoundError) {
    return fromApiError(error, stage, baseUrlMode);
  }

  if (error instanceof RateLimitError) {
    return fromApiError(error, stage, baseUrlMode);
  }

  if (error instanceof InternalServerError) {
    return fromApiError(error, stage, baseUrlMode);
  }

  if (error instanceof APIConnectionTimeoutError) {
    return fromConnectionError(error, stage, baseUrlMode);
  }

  if (error instanceof APIConnectionError) {
    return fromConnectionError(error, stage, baseUrlMode);
  }

  if (error instanceof APIError) {
    return fromApiError(error, stage, baseUrlMode);
  }

  if (error instanceof SyntaxError) {
    return new EmbeddingServiceError({
      code: "EMBEDDING_INVALID_RESPONSE",
      message: messageForCode("EMBEDDING_INVALID_RESPONSE"),
      status: 502,
      stage,
      baseUrlMode,
      errorName: safeErrorName(error),
    });
  }

  if (error instanceof TypeError) {
    const networkCode = extractNetworkCode(error);
    if (networkCode) {
      const code = mapNetworkCode(networkCode);
      return new EmbeddingServiceError({
        code,
        message: messageForCode(code),
        status: httpStatusForCode(code),
        stage,
        baseUrlMode,
        errorName: safeErrorName(error),
        networkCode,
      });
    }

    if (error.message.includes("fetch")) {
      return new EmbeddingServiceError({
        code: "EMBEDDING_NETWORK_ERROR",
        message: messageForCode("EMBEDDING_NETWORK_ERROR"),
        status: 503,
        stage,
        baseUrlMode,
        errorName: safeErrorName(error),
      });
    }
  }

  const networkCode = extractNetworkCode(error);
  if (networkCode) {
    const code = mapNetworkCode(networkCode);
    return new EmbeddingServiceError({
      code,
      message: messageForCode(code),
      status: httpStatusForCode(code),
      stage,
      baseUrlMode,
      errorName: safeErrorName(error),
      networkCode,
    });
  }

  if (isRecord(error)) {
    const providerStatus = safeProviderStatus(error.status);
    if (providerStatus !== undefined) {
      const safeText =
        typeof error.message === "string" ? error.message.toLowerCase() : "";
      const code = mapHttpStatus(providerStatus, safeText);
      return new EmbeddingServiceError({
        code,
        message: messageForCode(code),
        status: httpStatusForCode(code, providerStatus),
        stage,
        baseUrlMode,
        errorName: safeErrorName(error),
        providerStatus,
        providerCode: safeProviderCode(error.code),
        providerType: safeProviderType(error.type),
        requestId: safeRequestId(error),
      });
    }
  }

  return new EmbeddingServiceError({
    code: "EMBEDDING_UNKNOWN_ERROR",
    message: messageForCode("EMBEDDING_UNKNOWN_ERROR"),
    status: 500,
    stage,
    baseUrlMode,
    errorName: safeErrorName(error),
  });
}

export type NativeFetchDiagnostic = {
  httpStatus?: number;
  providerCode?: string;
  providerType?: string;
  requestId?: string;
  networkCode?: string;
  success: boolean;
  vectorLength?: number;
};

export function mapNativeFetchDiagnostic(
  diagnostic: NativeFetchDiagnostic,
  baseUrlMode: BaseUrlMode,
): EmbeddingServiceError {
  if (diagnostic.success) {
    return new EmbeddingServiceError({
      code: "EMBEDDING_SDK_ERROR",
      message: messageForCode("EMBEDDING_SDK_ERROR"),
      status: 502,
      stage: "request",
      baseUrlMode,
      providerStatus: diagnostic.httpStatus,
      providerCode: diagnostic.providerCode,
      providerType: diagnostic.providerType,
      requestId: diagnostic.requestId,
    });
  }

  if (diagnostic.networkCode) {
    const code = mapNetworkCode(diagnostic.networkCode);
    return new EmbeddingServiceError({
      code,
      message: messageForCode(code),
      status: httpStatusForCode(code),
      stage: "request",
      baseUrlMode,
      networkCode: diagnostic.networkCode,
    });
  }

  const code = mapHttpStatus(diagnostic.httpStatus, "");
  return new EmbeddingServiceError({
    code,
    message: messageForCode(code),
    status: httpStatusForCode(code, diagnostic.httpStatus),
    stage: "request",
    baseUrlMode,
    providerStatus: diagnostic.httpStatus,
    providerCode: diagnostic.providerCode,
    providerType: diagnostic.providerType,
    requestId: diagnostic.requestId,
  });
}

export function logEmbeddingHealthFailure(error: EmbeddingServiceError): void {
  const parts = [
    "operation=embedding-health-check",
    `stage=${error.stage ?? "request"}`,
    `code=${error.code}`,
  ];

  if (error.providerStatus !== undefined) {
    parts.push(`status=${error.providerStatus}`);
  }
  if (error.providerCode) {
    parts.push(`providerCode=${error.providerCode}`);
  }
  if (error.networkCode) {
    parts.push(`networkCode=${error.networkCode}`);
  }
  if (error.baseUrlMode) {
    parts.push(`baseUrlMode=${error.baseUrlMode}`);
  }
  if (error.requestId) {
    parts.push(`requestId=${error.requestId}`);
  }

  console.error(parts.join(" "));
}

export function buildHealthFailureResponse(
  error: EmbeddingServiceError,
  baseUrlMode: BaseUrlMode,
  stage: EmbeddingDiagnosticStage,
): {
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
} {
  const details = error.toHealthFailure(baseUrlMode, stage);

  return {
    connected: false,
    provider: "阿里云百炼",
    model: "text-embedding-v4",
    dimensions: 1024,
    code: details.code,
    message: details.message,
    stage: details.stage,
    baseUrlMode: details.baseUrlMode,
    ...(details.errorName ? { errorName: details.errorName } : {}),
    ...(details.providerStatus !== undefined
      ? { providerStatus: details.providerStatus }
      : {}),
    ...(details.providerCode ? { providerCode: details.providerCode } : {}),
    ...(details.providerType ? { providerType: details.providerType } : {}),
    ...(details.networkCode ? { networkCode: details.networkCode } : {}),
    ...(details.requestId ? { requestId: details.requestId } : {}),
  };
}
