import "server-only";

import type { User } from "@supabase/supabase-js";
import { cache } from "react";
import { cookies } from "next/headers";
import { logHistoryAuth } from "@/lib/auth/history-auth-log";
import {
  AuthSessionError,
  UnauthenticatedError,
} from "@/lib/auth/require-authenticated-user";
import {
  hasLikelySupabaseAuthCookies,
  resolveAuthenticatedSubjectViaClaims,
} from "@/lib/auth/verified-claims";
import { createClient } from "@/lib/supabase/server";

export type AuthenticatedPrincipal = {
  id: string;
  email?: string;
};

export type RequestAuthResult = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: User | null;
  error: { message: string } | null;
  userId: string | null;
  /** 认证服务瞬时不可用（有 Cookie 但 claims 校验失败且为传输错误） */
  authSessionUnavailable: boolean;
};

/**
 * 同一次请求内只创建一次客户端并只调用 getClaims（经签名校验 sub / email）。
 * Layout 与历史页面通过 React cache() 共享此结果，避免重复 getClaims。
 */
export const getRequestAuth = cache(async function getRequestAuth(): Promise<RequestAuthResult> {
  const supabase = await createClient();
  const cookieStore = await cookies();

  if (!hasLikelySupabaseAuthCookies(cookieStore.getAll())) {
    logHistoryAuth({
      status: "unauthenticated",
      method: "getClaims",
      durationMs: 0,
    });
    return {
      supabase,
      user: null,
      error: null,
      userId: null,
      authSessionUnavailable: false,
    };
  }

  const resolved = await resolveAuthenticatedSubjectViaClaims(supabase);
  logHistoryAuthFromClaimsResult(resolved);

  if (resolved.ok) {
    const user = {
      id: resolved.subject,
      email: resolved.email ?? undefined,
    } as User;
    return {
      supabase,
      user,
      error: null,
      userId: resolved.subject,
      authSessionUnavailable: false,
    };
  }

  if (resolved.reason === "transient_failure") {
    return {
      supabase,
      user: null,
      error: { message: "transient_failure" },
      userId: null,
      authSessionUnavailable: true,
    };
  }

  return {
    supabase,
    user: null,
    error: null,
    userId: null,
    authSessionUnavailable: false,
  };
});

/**
 * 将 getRequestAuth 结果解析为已认证主体；认证失败时抛出项目标准错误。
 */
export function assertRequestAuthenticated(
  auth: RequestAuthResult,
): { supabase: RequestAuthResult["supabase"]; user: AuthenticatedPrincipal } {
  if (auth.userId && auth.user) {
    return {
      supabase: auth.supabase,
      user: {
        id: auth.userId,
        email: auth.user.email,
      },
    };
  }

  if (auth.authSessionUnavailable) {
    throw new AuthSessionError();
  }

  throw new UnauthenticatedError();
}

function logHistoryAuthFromClaimsResult(
  result: Awaited<ReturnType<typeof resolveAuthenticatedSubjectViaClaims>>,
): void {
  if (result.ok) {
    logHistoryAuth({
      status: result.attempts > 1 ? "retry" : "ok",
      method: "getClaims",
      durationMs: result.durationMs,
    });
    return;
  }

  const status =
    result.reason === "transient_failure" ? "failed" : "unauthenticated";

  logHistoryAuth({
    status,
    method: "getClaims",
    durationMs: result.durationMs,
  });
}
