/** 共享 HTTP/传输层临时错误判断（认证与只读数据库查询复用）。 */

export function isTransientHttpServerError(status: number | undefined): boolean {
  if (status === undefined || !Number.isFinite(status)) {
    return false;
  }
  return status === 502 || status === 503 || status === 504 || (status >= 500 && status < 600);
}

function readErrorName(error: unknown): string {
  if (error && typeof error === "object" && "name" in error) {
    return String((error as { name: unknown }).name ?? "");
  }
  return "";
}

function readErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message ?? "");
  }
  return "";
}

function readErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    return String((error as { code: unknown }).code ?? "");
  }
  return "";
}

/** 主动 abort / 超时（含 AbortSignal 与 PostgREST 返回体）。 */
export function isAbortOrTimeoutFailure(error: unknown): boolean {
  const name = readErrorName(error);
  if (name === "AbortError" || name === "TimeoutError") {
    return true;
  }

  const code = readErrorCode(error);
  if (
    code === "READ_ONLY_QUERY_TIMEOUT" ||
    code === "57014" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    code === "ETIMEDOUT"
  ) {
    return true;
  }

  const message = readErrorMessage(error).toLowerCase();
  return (
    message.includes("abort") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("read_only_query_timeout") ||
    message.includes("the operation was aborted") ||
    message.includes("this operation was aborted") ||
    message.includes("the user aborted a request")
  );
}

export function isTransientTransportError(error: unknown): boolean {
  if (isAbortOrTimeoutFailure(error)) {
    return true;
  }

  if (error instanceof Error) {
    const cause = (error as Error & { cause?: unknown }).cause;
    if (cause && typeof cause === "object" && cause !== null && "code" in cause) {
      const code = String((cause as { code: unknown }).code);
      if (
        code === "UND_ERR_CONNECT_TIMEOUT" ||
        code === "UND_ERR_SOCKET" ||
        code === "ECONNRESET" ||
        code === "ETIMEDOUT" ||
        code === "ENOTFOUND" ||
        code === "EAI_AGAIN"
      ) {
        return true;
      }
    }

    const message = error.message.toLowerCase();
    if (
      message.includes("fetch failed") ||
      message.includes("network") ||
      message.includes("connect timeout")
    ) {
      return true;
    }
  }

  if (error && typeof error === "object" && "status" in error) {
    return isTransientHttpServerError(Number((error as { status: unknown }).status));
  }

  return false;
}

type PostgrestLikeError = {
  code?: string;
  message?: string;
};

/** 只读查询不得重试的 PostgREST / Postgres 业务或权限错误。 */
export function isNonRetryablePostgrestError(
  error: PostgrestLikeError | null | undefined,
  httpStatus?: number,
): boolean {
  if (!error) {
    return false;
  }

  if (isAbortOrTimeoutFailure(error)) {
    return false;
  }

  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (httpStatus === 400 || httpStatus === 401 || httpStatus === 403 || httpStatus === 404) {
    return true;
  }

  if (code === "42501" || message.includes("row-level security")) {
    return true;
  }

  if (
    code === "42703" ||
    code === "42P01" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    code === "PGRST116" ||
    code.startsWith("PGRST")
  ) {
    return true;
  }

  if (
    message.includes("unique constraint") ||
    message.includes("duplicate key") ||
    message.includes("invalid input")
  ) {
    return true;
  }

  return false;
}

export function isTransientReadOnlyFailure(
  error: unknown,
  httpStatus?: number,
): boolean {
  if (isTransientTransportError(error)) {
    return true;
  }
  return isTransientHttpServerError(httpStatus);
}
