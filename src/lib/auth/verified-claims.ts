import type { AuthError } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/server";
import {
  isTransientTransportError,
} from "@/lib/http/is-transient-transport-error";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const REVIEW_START_AUTH_ATTEMPT_TIMEOUT_MS = 3_500;
export const REVIEW_START_AUTH_TOTAL_BUDGET_MS = 8_000;
export const REVIEW_START_AUTH_MAX_ATTEMPTS = 2;
export const REVIEW_START_AUTH_RETRY_BACKOFF_MS = 300;

export type ResolveClaimsAuthOptions = {
  maxAttempts?: number;
  attemptTimeoutMs?: number;
  totalBudgetMs?: number;
};

export type ResolveClaimsAuthResult =
  | {
      ok: true;
      subject: string;
      email: string | null;
      attempts: number;
      durationMs: number;
    }
  | {
      ok: false;
      reason: "unauthenticated" | "transient_failure";
      attempts: number;
      durationMs: number;
    };

export function readAuthenticatedSubject(
  claims: Record<string, unknown> | undefined,
): string | null {
  const sub = claims?.sub;
  return typeof sub === "string" && sub.length > 0 ? sub : null;
}

export function readAuthenticatedEmail(
  claims: Record<string, unknown> | undefined,
): string | null {
  const email = claims?.email;
  return typeof email === "string" && email.length > 0 ? email : null;
}

/** 是否存在 Supabase 会话 Cookie（无 Cookie 时不发起远程认证）。 */
export function hasLikelySupabaseAuthCookies(
  cookies: ReadonlyArray<{ name: string; value?: string }>,
): boolean {
  return cookies.some((cookie) => {
    if (!cookie.value || cookie.value.length === 0) {
      return false;
    }
    const name = cookie.name.toLowerCase();
    return name.includes("auth-token") || name.startsWith("sb-");
  });
}

export function isTransientAuthTransportError(error: unknown): boolean {
  return isTransientTransportError(error);
}

/** 明确未登录 / 令牌无效：不得重试。 */
export function isDefinitiveUnauthenticatedAuthError(
  error: AuthError | null | undefined,
): boolean {
  if (!error) {
    return false;
  }

  const name = error.name?.toLowerCase() ?? "";
  const message = error.message?.toLowerCase() ?? "";
  const status = "status" in error ? Number(error.status) : NaN;

  if (status === 401 || status === 403) {
    return true;
  }

  if (name.includes("authsessionmissing")) {
    return true;
  }

  if (
    message.includes("session missing") ||
    message.includes("not logged in") ||
    message.includes("invalid jwt") ||
    message.includes("jwt expired") ||
    message.includes("token expired") ||
    message.includes("invalid claim") ||
    message.includes("unable to parse") ||
    message.includes("malformed")
  ) {
    return true;
  }

  if (
    (status === 400 || status === 401) &&
    (message.includes("session") ||
      message.includes("jwt") ||
      message.includes("token"))
  ) {
    return true;
  }

  return false;
}

async function loadClaimsOnce(
  supabase: SupabaseServerClient,
  timeoutMs: number,
): Promise<{
  data: Awaited<ReturnType<SupabaseServerClient["auth"]["getClaims"]>>["data"];
  error: Awaited<ReturnType<SupabaseServerClient["auth"]["getClaims"]>>["error"];
  timedOut: boolean;
  transportError: unknown;
}> {
  try {
    const result = await Promise.race([
      supabase.auth.getClaims(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AUTH_CLAIMS_TIMEOUT")), timeoutMs);
      }),
    ]);
    return {
      data: result.data,
      error: result.error,
      timedOut: false,
      transportError: null,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "AUTH_CLAIMS_TIMEOUT") {
      return { data: null, error: null, timedOut: true, transportError: error };
    }
    return { data: null, error: null, timedOut: false, transportError: error };
  }
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitBeforeClaimsRetry(
  remainingBudgetMs: number,
  backoffMs: number = REVIEW_START_AUTH_RETRY_BACKOFF_MS,
): Promise<void> {
  const delay = Math.min(
    backoffMs,
    Math.max(0, remainingBudgetMs - 50),
  );
  if (delay > 0) {
    await sleepMs(delay);
  }
}

/**
 * 通过经签名校验的 JWT claims 解析当前用户 subject（sub）。
 * 仅对瞬时网络/5xx 错误重试一次；总等待时间有上限。
 */
export async function resolveAuthenticatedSubjectViaClaims(
  supabase: SupabaseServerClient,
  options?: ResolveClaimsAuthOptions,
): Promise<ResolveClaimsAuthResult> {
  const maxAttempts = options?.maxAttempts ?? REVIEW_START_AUTH_MAX_ATTEMPTS;
  const attemptTimeoutMs =
    options?.attemptTimeoutMs ?? REVIEW_START_AUTH_ATTEMPT_TIMEOUT_MS;
  const totalBudgetMs =
    options?.totalBudgetMs ?? REVIEW_START_AUTH_TOTAL_BUDGET_MS;

  const startedAt = Date.now();
  let attempts = 0;
  let sawTransientFailure = false;

  while (attempts < maxAttempts) {
    const elapsed = Date.now() - startedAt;
    const remainingBudget = totalBudgetMs - elapsed;
    if (remainingBudget <= 0) {
      break;
    }

    attempts += 1;
    const thisTimeout = Math.min(attemptTimeoutMs, remainingBudget);
    const { data, error, timedOut, transportError } = await loadClaimsOnce(
      supabase,
      thisTimeout,
    );

    if (transportError !== null) {
      if (isTransientAuthTransportError(transportError)) {
        sawTransientFailure = true;
        if (attempts < maxAttempts) {
          await waitBeforeClaimsRetry(totalBudgetMs - (Date.now() - startedAt));
          continue;
        }
        break;
      }
      return {
        ok: false,
        reason: "unauthenticated",
        attempts,
        durationMs: Date.now() - startedAt,
      };
    }

    if (timedOut) {
      sawTransientFailure = true;
      if (attempts < maxAttempts) {
        await waitBeforeClaimsRetry(totalBudgetMs - (Date.now() - startedAt));
        continue;
      }
      break;
    }

    if (error) {
      if (isDefinitiveUnauthenticatedAuthError(error)) {
        return {
          ok: false,
          reason: "unauthenticated",
          attempts,
          durationMs: Date.now() - startedAt,
        };
      }
      if (isTransientAuthTransportError(error)) {
        sawTransientFailure = true;
        if (attempts < maxAttempts) {
          await waitBeforeClaimsRetry(totalBudgetMs - (Date.now() - startedAt));
          continue;
        }
        break;
      }
      return {
        ok: false,
        reason: "unauthenticated",
        attempts,
        durationMs: Date.now() - startedAt,
      };
    }

    const claimsRecord = data?.claims as Record<string, unknown> | undefined;
    const subject = readAuthenticatedSubject(claimsRecord);
    if (subject) {
      return {
        ok: true,
        subject,
        email: readAuthenticatedEmail(claimsRecord),
        attempts,
        durationMs: Date.now() - startedAt,
      };
    }

    return {
      ok: false,
      reason: "unauthenticated",
      attempts,
      durationMs: Date.now() - startedAt,
    };
  }

  if (sawTransientFailure) {
    return {
      ok: false,
      reason: "transient_failure",
      attempts,
      durationMs: Date.now() - startedAt,
    };
  }

  return {
    ok: false,
    reason: "unauthenticated",
    attempts,
    durationMs: Date.now() - startedAt,
  };
}
