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
import type { DeepSeekErrorCode } from "@/types/deepseek";
import { ExternalRequestTimeoutError } from "@/lib/http/fetch-with-timeout";

const TLS_NETWORK_CODES = new Set([
  "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
]);

export type DeepSeekSafeErrorDetails = {
  code: DeepSeekErrorCode;
  message: string;
  status: number;
  providerStatus?: number;
  providerCode?: string;
  requestId?: string;
};

export class DeepSeekServiceError extends Error {
  readonly code: DeepSeekErrorCode;
  readonly status: number;
  readonly providerStatus?: number;
  readonly providerCode?: string;
  readonly requestId?: string;

  constructor(details: DeepSeekSafeErrorDetails) {
    super(details.message);
    this.name = "DeepSeekServiceError";
    this.code = details.code;
    this.status = details.status;
    this.providerStatus = details.providerStatus;
    this.providerCode = details.providerCode;
    this.requestId = details.requestId;
  }

  toHealthFailure(): DeepSeekSafeErrorDetails {
    return {
      code: this.code,
      message: this.message,
      status: this.status,
      ...(this.providerStatus !== undefined
        ? { providerStatus: this.providerStatus }
        : {}),
      ...(this.providerCode ? { providerCode: this.providerCode } : {}),
      ...(this.requestId ? { requestId: this.requestId } : {}),
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function safeProviderCode(value: unknown): string | undefined {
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
  providerStatus?: number;
  providerCode?: string;
  requestId?: string;
} {
  return {
    providerStatus: safeProviderStatus(error.status),
    providerCode: safeProviderCode(error.code),
    requestId: safeRequestId(error),
  };
}

function messageForCode(code: DeepSeekErrorCode): string {
  switch (code) {
    case "DEEPSEEK_CONFIG_MISSING":
      return "DeepSeek环境变量配置不完整或格式不正确";
    case "DEEPSEEK_UNAUTHORIZED":
      return "DeepSeek API Key无效或已失效";
    case "DEEPSEEK_ACCESS_DENIED":
      return "当前API Key没有模型调用权限";
    case "DEEPSEEK_BALANCE_INSUFFICIENT":
      return "DeepSeek账户余额不足或存在欠费";
    case "DEEPSEEK_RATE_LIMITED":
      return "DeepSeek请求过于频繁，请稍后重试";
    case "DEEPSEEK_TIMEOUT":
      return "连接DeepSeek服务超时";
    case "DEEPSEEK_NETWORK_ERROR":
      return "无法连接DeepSeek服务，请检查网络和服务地址";
    case "DEEPSEEK_MODEL_NOT_FOUND":
      return "当前账户未找到指定DeepSeek模型";
    case "DEEPSEEK_PROVIDER_ERROR":
      return "DeepSeek服务暂时异常";
    case "DEEPSEEK_INVALID_RESPONSE":
      return "DeepSeek返回的数据结构不符合预期";
    case "DEEPSEEK_UNKNOWN_ERROR":
      return "出现尚未识别的本地异常";
  }
}

function mapNetworkCode(networkCode: string | undefined): DeepSeekErrorCode {
  switch (networkCode) {
    case "ETIMEDOUT":
    case "UND_ERR_CONNECT_TIMEOUT":
    case "ESOCKETTIMEDOUT":
      return "DEEPSEEK_TIMEOUT";
    default:
      if (networkCode && TLS_NETWORK_CODES.has(networkCode)) {
        return "DEEPSEEK_NETWORK_ERROR";
      }
      return "DEEPSEEK_NETWORK_ERROR";
  }
}

function mapHttpStatus(
  status: number | undefined,
  safeText: string,
): DeepSeekErrorCode {
  if (status === 401) {
    return "DEEPSEEK_UNAUTHORIZED";
  }
  if (status === 403) {
    return "DEEPSEEK_ACCESS_DENIED";
  }
  if (status === 404) {
    return "DEEPSEEK_MODEL_NOT_FOUND";
  }
  if (status === 408) {
    return "DEEPSEEK_TIMEOUT";
  }
  if (status === 429) {
    return "DEEPSEEK_RATE_LIMITED";
  }
  if (
    status === 402 ||
    /(quota|balance|arrears|insufficient|欠费|余额不足|额度不足)/u.test(safeText)
  ) {
    return "DEEPSEEK_BALANCE_INSUFFICIENT";
  }
  if (status !== undefined && status >= 500 && status <= 599) {
    return "DEEPSEEK_PROVIDER_ERROR";
  }
  return "DEEPSEEK_UNKNOWN_ERROR";
}

function httpStatusForCode(
  code: DeepSeekErrorCode,
  providerStatus?: number,
): number {
  switch (code) {
    case "DEEPSEEK_CONFIG_MISSING":
      return 500;
    case "DEEPSEEK_UNAUTHORIZED":
      return 401;
    case "DEEPSEEK_ACCESS_DENIED":
      return 403;
    case "DEEPSEEK_BALANCE_INSUFFICIENT":
      return providerStatus ?? 402;
    case "DEEPSEEK_RATE_LIMITED":
      return 429;
    case "DEEPSEEK_MODEL_NOT_FOUND":
      return 404;
    case "DEEPSEEK_TIMEOUT":
    case "DEEPSEEK_NETWORK_ERROR":
      return 503;
    case "DEEPSEEK_INVALID_RESPONSE":
      return 502;
    case "DEEPSEEK_PROVIDER_ERROR":
      return providerStatus ?? 502;
    case "DEEPSEEK_UNKNOWN_ERROR":
      return 500;
  }
}

function fromApiError(error: APIError): DeepSeekServiceError {
  const fields = extractApiErrorFields(error);
  const status = fields.providerStatus ?? 502;
  const safeText = error.message.toLowerCase();
  const code = mapHttpStatus(status, safeText);

  return new DeepSeekServiceError({
    code,
    message: messageForCode(code),
    status: httpStatusForCode(code, status),
    ...fields,
  });
}

function fromConnectionError(
  error: APIConnectionError | APIConnectionTimeoutError,
): DeepSeekServiceError {
  const networkCode = extractNetworkCode(error);
  const code =
    error instanceof APIConnectionTimeoutError
      ? "DEEPSEEK_TIMEOUT"
      : mapNetworkCode(networkCode);

  return new DeepSeekServiceError({
    code,
    message: messageForCode(code),
    status: httpStatusForCode(code),
  });
}

export function toDeepSeekServiceError(error: unknown): DeepSeekServiceError {
  if (error instanceof ExternalRequestTimeoutError) {
    return new DeepSeekServiceError({
      code: "DEEPSEEK_TIMEOUT",
      message: messageForCode("DEEPSEEK_TIMEOUT"),
      status: httpStatusForCode("DEEPSEEK_TIMEOUT"),
    });
  }

  if (error instanceof DeepSeekServiceError) {
    return error;
  }

  if (error instanceof AuthenticationError) {
    return fromApiError(error);
  }

  if (error instanceof BadRequestError) {
    return fromApiError(error);
  }

  if (error instanceof PermissionDeniedError) {
    return fromApiError(error);
  }

  if (error instanceof NotFoundError) {
    return fromApiError(error);
  }

  if (error instanceof RateLimitError) {
    return fromApiError(error);
  }

  if (error instanceof InternalServerError) {
    return fromApiError(error);
  }

  if (error instanceof APIConnectionTimeoutError) {
    return fromConnectionError(error);
  }

  if (error instanceof APIConnectionError) {
    return fromConnectionError(error);
  }

  if (error instanceof APIError) {
    return fromApiError(error);
  }

  if (error instanceof SyntaxError) {
    return new DeepSeekServiceError({
      code: "DEEPSEEK_INVALID_RESPONSE",
      message: messageForCode("DEEPSEEK_INVALID_RESPONSE"),
      status: 502,
    });
  }

  if (error instanceof TypeError) {
    const networkCode = extractNetworkCode(error);
    if (networkCode) {
      const code = mapNetworkCode(networkCode);
      return new DeepSeekServiceError({
        code,
        message: messageForCode(code),
        status: httpStatusForCode(code),
      });
    }

    if (error.message.includes("fetch")) {
      return new DeepSeekServiceError({
        code: "DEEPSEEK_NETWORK_ERROR",
        message: messageForCode("DEEPSEEK_NETWORK_ERROR"),
        status: 503,
      });
    }
  }

  const networkCode = extractNetworkCode(error);
  if (networkCode) {
    const code = mapNetworkCode(networkCode);
    return new DeepSeekServiceError({
      code,
      message: messageForCode(code),
      status: httpStatusForCode(code),
    });
  }

  if (isRecord(error)) {
    const providerStatus = safeProviderStatus(error.status);
    if (providerStatus !== undefined) {
      const safeText =
        typeof error.message === "string" ? error.message.toLowerCase() : "";
      const code = mapHttpStatus(providerStatus, safeText);
      return new DeepSeekServiceError({
        code,
        message: messageForCode(code),
        status: httpStatusForCode(code, providerStatus),
        providerStatus,
        providerCode: safeProviderCode(error.code),
        requestId: safeRequestId(error),
      });
    }
  }

  return new DeepSeekServiceError({
    code: "DEEPSEEK_UNKNOWN_ERROR",
    message: messageForCode("DEEPSEEK_UNKNOWN_ERROR"),
    status: 500,
  });
}

export function logDeepSeekHealthFailure(error: DeepSeekServiceError): void {
  const parts = [
    "operation=deepseek-health-check",
    `code=${error.code}`,
  ];

  if (error.providerStatus !== undefined) {
    parts.push(`status=${error.providerStatus}`);
  }
  if (error.providerCode) {
    parts.push(`providerCode=${error.providerCode}`);
  }
  if (error.requestId) {
    parts.push(`requestId=${error.requestId}`);
  }

  console.error(parts.join(" "));
}

export function buildDeepSeekHealthFailureResponse(
  error: DeepSeekServiceError,
): {
  connected: false;
  code: DeepSeekErrorCode;
  message: string;
  providerStatus?: number;
  providerCode?: string;
  requestId?: string;
} {
  const details = error.toHealthFailure();

  return {
    connected: false,
    code: details.code,
    message: details.message,
    ...(details.providerStatus !== undefined
      ? { providerStatus: details.providerStatus }
      : {}),
    ...(details.providerCode ? { providerCode: details.providerCode } : {}),
    ...(details.requestId ? { requestId: details.requestId } : {}),
  };
}
