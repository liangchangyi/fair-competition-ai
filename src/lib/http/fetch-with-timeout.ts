export class ExternalRequestTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`External request timed out after ${timeoutMs}ms`);
    this.name = "ExternalRequestTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

export type FetchWithTimeoutInit = RequestInit & {
  timeoutMs: number;
};

function isAbortError(error: unknown): boolean {
  return (
    error instanceof DOMException
      ? error.name === "AbortError"
      : error instanceof Error && error.name === "AbortError"
  );
}

/**
 * 带超时的 fetch；合并外部 AbortSignal，不记录请求体或请求头。
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: FetchWithTimeoutInit,
): Promise<Response> {
  const { timeoutMs, signal: externalSignal, ...restInit } = init;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, {
      ...restInit,
      signal: controller.signal,
    });
  } catch (error: unknown) {
    if (timedOut && !externalSignal?.aborted) {
      throw new ExternalRequestTimeoutError(timeoutMs);
    }
    if (isAbortError(error) && timedOut) {
      throw new ExternalRequestTimeoutError(timeoutMs);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function createFetchWithTimeout(defaultTimeoutMs: number) {
  return (input: RequestInfo | URL, init?: RequestInit) =>
    fetchWithTimeout(input, {
      ...(init ?? {}),
      timeoutMs: defaultTimeoutMs,
    });
}
