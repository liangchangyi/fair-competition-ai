import "server-only";

import {
  isAbortOrTimeoutFailure,
  isNonRetryablePostgrestError,
  isTransientReadOnlyFailure,
} from "@/lib/http/is-transient-transport-error";

export const READ_ONLY_QUERY_TIMEOUT_MS = 3500;
export const READ_ONLY_QUERY_MAX_ATTEMPTS = 2;
export const READ_ONLY_QUERY_RETRY_DELAY_MS = 300;

/** 工具主动超时或等价 abort 的固定安全错误代码。 */
export const READ_ONLY_QUERY_TIMEOUT_CODE = "READ_ONLY_QUERY_TIMEOUT" as const;

export type ReadOnlyPostgrestResult = {
  data: unknown;
  error: { code?: string; message?: string } | null;
  count?: number | null;
  status?: number;
  statusText?: string;
};

export class ReadOnlyQueryUnavailableError extends Error {
  readonly code = "READ_ONLY_QUERY_UNAVAILABLE" as const;
  readonly queryName: string;
  readonly causeCode: string;

  constructor(queryName: string, causeCode?: string) {
    super("Read-only Supabase query unavailable");
    this.name = "ReadOnlyQueryUnavailableError";
    this.queryName = queryName;
    this.causeCode = causeCode?.trim() || "READ_ONLY_QUERY_UNAVAILABLE";
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function logHistoryReadQuery(input: {
  queryName: string;
  status: "success" | "retry" | "failed";
  attempt: 1 | 2;
  durationMs: number;
  errorCode?: string;
}): void {
  const parts = [
    "operation=history-read-query",
    `queryName=${input.queryName}`,
    `status=${input.status}`,
    `attempt=${input.attempt}`,
    `durationMs=${input.durationMs}`,
  ];
  if (input.errorCode) {
    parts.push(`errorCode=${input.errorCode}`);
  }
  const line = parts.join(" ");

  if (input.status === "failed") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}

function readHttpStatus(result: ReadOnlyPostgrestResult): number | undefined {
  if (typeof result.status === "number" && Number.isFinite(result.status)) {
    return result.status;
  }
  return undefined;
}

function resolveTransportErrorCode(error: unknown): string {
  if (isAbortOrTimeoutFailure(error)) {
    return READ_ONLY_QUERY_TIMEOUT_CODE;
  }
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code ?? "").trim();
    if (code) {
      return code;
    }
  }
  return "TRANSPORT_ERROR";
}

function shouldRetryResult(
  result: ReadOnlyPostgrestResult,
  attempt: number,
  maxAttempts: number = READ_ONLY_QUERY_MAX_ATTEMPTS,
): boolean {
  if (attempt >= maxAttempts) {
    return false;
  }

  const httpStatus = readHttpStatus(result);
  if (result.error) {
    if (isNonRetryablePostgrestError(result.error, httpStatus)) {
      return false;
    }
    return isTransientReadOnlyFailure(result.error, httpStatus);
  }

  return isTransientReadOnlyFailure(null, httpStatus);
}

/**
 * 只读 Supabase 查询执行器：单次超时 + 最多重试一次。
 * 仅用于 SELECT/COUNT 等无副作用读取；每次 attempt 使用新的 builder 与 AbortSignal。
 */
export async function executeReadOnlySupabaseQuery<
  T extends ReadOnlyPostgrestResult,
>(input: {
  queryName: string;
  query: (signal: AbortSignal) => PromiseLike<T> | T;
  /** 仅供验收脚本 mock 缩短等待；生产调用方不得传入。 */
  timingOverrides?: {
    timeoutMs?: number;
    maxAttempts?: number;
    retryDelayMs?: number;
  };
}): Promise<T> {
  const timeoutMs =
    input.timingOverrides?.timeoutMs ?? READ_ONLY_QUERY_TIMEOUT_MS;
  const maxAttempts =
    input.timingOverrides?.maxAttempts ?? READ_ONLY_QUERY_MAX_ATTEMPTS;
  const retryDelayMs =
    input.timingOverrides?.retryDelayMs ?? READ_ONLY_QUERY_RETRY_DELAY_MS;

  let lastCauseCode = "READ_ONLY_QUERY_UNAVAILABLE";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const attemptStarted = performance.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      const result = await input.query(controller.signal);
      clearTimeout(timeoutId);

      // AbortSignal 触发后，部分客户端以 result.error 返回而非 throw。
      // 注意：成功的 head:true COUNT 也会 data=null，不得仅凭 data==null 判定超时。
      if (controller.signal.aborted && result.error) {
        const abortError = result.error;
        lastCauseCode = resolveTransportErrorCode(abortError);

        if (attempt < maxAttempts && isTransientReadOnlyFailure(abortError)) {
          logHistoryReadQuery({
            queryName: input.queryName,
            status: "retry",
            attempt: attempt as 1 | 2,
            durationMs: Math.round(performance.now() - attemptStarted),
            errorCode: lastCauseCode,
          });
          await sleepMs(retryDelayMs);
          continue;
        }

        logHistoryReadQuery({
          queryName: input.queryName,
          status: "failed",
          attempt: attempt as 1 | 2,
          durationMs: Math.round(performance.now() - attemptStarted),
          errorCode: lastCauseCode,
        });
        throw new ReadOnlyQueryUnavailableError(
          input.queryName,
          lastCauseCode,
        );
      }

      if (shouldRetryResult(result, attempt, maxAttempts)) {
        lastCauseCode =
          resolveTransportErrorCode(result.error) || "TRANSIENT_HTTP";
        logHistoryReadQuery({
          queryName: input.queryName,
          status: "retry",
          attempt: attempt as 1 | 2,
          durationMs: Math.round(performance.now() - attemptStarted),
          errorCode: lastCauseCode,
        });
        if (attempt < maxAttempts) {
          await sleepMs(retryDelayMs);
          continue;
        }
        logHistoryReadQuery({
          queryName: input.queryName,
          status: "failed",
          attempt: attempt as 1 | 2,
          durationMs: Math.round(performance.now() - attemptStarted),
          errorCode: lastCauseCode,
        });
        throw new ReadOnlyQueryUnavailableError(
          input.queryName,
          lastCauseCode,
        );
      }

      logHistoryReadQuery({
        queryName: input.queryName,
        status: "success",
        attempt: attempt as 1 | 2,
        durationMs: Math.round(performance.now() - attemptStarted),
        errorCode: result.error?.code,
      });
      return result;
    } catch (error: unknown) {
      clearTimeout(timeoutId);

      if (error instanceof ReadOnlyQueryUnavailableError) {
        throw error;
      }

      lastCauseCode = resolveTransportErrorCode(error);
      const canRetry =
        attempt < maxAttempts &&
        isTransientReadOnlyFailure(error, undefined);

      if (canRetry) {
        logHistoryReadQuery({
          queryName: input.queryName,
          status: "retry",
          attempt: attempt as 1 | 2,
          durationMs: Math.round(performance.now() - attemptStarted),
          errorCode: lastCauseCode,
        });
        await sleepMs(retryDelayMs);
        continue;
      }

      logHistoryReadQuery({
        queryName: input.queryName,
        status: "failed",
        attempt: attempt as 1 | 2,
        durationMs: Math.round(performance.now() - attemptStarted),
        errorCode: lastCauseCode,
      });
      throw new ReadOnlyQueryUnavailableError(input.queryName, lastCauseCode);
    }
  }

  throw new ReadOnlyQueryUnavailableError(input.queryName, lastCauseCode);
}
