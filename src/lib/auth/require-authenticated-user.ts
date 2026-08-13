import "server-only";

import type { AuthError, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  hasLikelySupabaseAuthCookies,
  resolveAuthenticatedSubjectViaClaims,
} from "@/lib/auth/verified-claims";
export type AuthenticatedUserContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: User;
};

export const AUTH_SESSION_UNAVAILABLE_MESSAGE =
  "认证服务暂时不可用，请稍后重试。";

export const HISTORY_DATA_UNAVAILABLE_MESSAGE =
  "历史记录服务暂时不可用，请稍后重试。";

export const HISTORY_DETAIL_LOAD_ERROR_MESSAGE =
  "暂时无法加载历史记录，请重试。";

/**
 * 确认请求未携带有效登录会话（user === null）。
 */
export class UnauthenticatedError extends Error {
  readonly code = "UNAUTHENTICATED" as const;

  constructor(message = "当前没有有效登录会话") {
    super(message);
    this.name = "UnauthenticatedError";
  }
}

/**
 * 认证服务瞬时不可用（网络、认证服务异常等），不得映射为未登录。
 */
export class AuthSessionError extends Error {
  readonly code = "AUTH_SESSION_ERROR" as const;

  constructor(message = AUTH_SESSION_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = "AuthSessionError";
  }
}

function isMissingSessionError(error: AuthError): boolean {
  const name = error.name?.toLowerCase() ?? "";
  const message = error.message?.toLowerCase() ?? "";
  const status = "status" in error ? Number(error.status) : NaN;

  if (name.includes("authsessionmissing")) {
    return true;
  }
  if (
    message.includes("session missing") ||
    message.includes("not logged in") ||
    message.includes("no user") ||
    message.includes("user not found") ||
    message.includes("refresh token") ||
    message.includes("invalid jwt") ||
    message.includes("jwt expired")
  ) {
    return true;
  }
  // 无 Cookie / 无会话时常见 400 / 401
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

/**
 * 唯一服务器端认证入口。
 * - Cookie 感知的 createClient
 * - 仅以 auth.getUser() 判定身份（不用 getSession）
 * - 不接受客户端 access token / userId
 * - 不使用 service role
 * - 不记录 Cookie、Token、用户 ID、邮箱
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedUserContext> {
  const supabase = await createClient();

  let user: User | null = null;
  let authError: AuthError | null = null;

  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
    authError = result.error;
  } catch {
    throw new AuthSessionError();
  }

  if (authError) {
    if (user === null && isMissingSessionError(authError)) {
      throw new UnauthenticatedError();
    }
    throw new AuthSessionError();
  }

  if (user === null) {
    throw new UnauthenticatedError();
  }

  return { supabase, user };
}

/**
 * 政策审查启动专用认证：复用经签名校验的 JWT claims（sub），不调用 getUser()。
 * Proxy 已做 getClaims 刷新；此处仅解析 claims 供 RLS 与任务归属使用。
 */
export async function requireAuthenticatedUserForReviewStart(): Promise<AuthenticatedUserContext> {
  const supabase = await createClient();
  const cookieStore = await cookies();

  if (!hasLikelySupabaseAuthCookies(cookieStore.getAll())) {
    throw new UnauthenticatedError();
  }

  const resolved = await resolveAuthenticatedSubjectViaClaims(supabase);
  logReviewStartClaimsAuth(resolved);

  if (resolved.ok) {
    return {
      supabase,
      user: { id: resolved.subject } as User,
    };
  }

  if (resolved.reason === "transient_failure") {
    throw new AuthSessionError();
  }

  throw new UnauthenticatedError();
}

function logReviewStartClaimsAuth(
  result: Awaited<ReturnType<typeof resolveAuthenticatedSubjectViaClaims>>,
): void {
  const line = [
    "operation=review-start-auth",
    "method=getClaims",
    `status=${result.ok ? "ok" : result.reason}`,
    `attempts=${result.attempts}`,
    `durationMs=${result.durationMs}`,
  ].join(" ");

  if (result.ok) {
    if (process.env.NODE_ENV === "development") {
      console.debug(line);
    }
    return;
  }

  if (result.reason === "transient_failure") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}

/** 开发诊断：仅输出布尔状态，禁止输出标识符与密钥。 */
export function logAuthRegression(input: {
  route: string;
  authenticated: boolean;
}): void {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  console.debug(
    [
      "operation=auth-regression",
      `route=${input.route}`,
      `authenticated=${input.authenticated}`,
    ].join(" "),
  );
}

/** 开发诊断：仅输出布尔状态，禁止输出标识符与密钥。 */
export function logFileAuthDiagnostic(input: {
  route: string;
  authenticated: boolean;
  authError: boolean;
}): void {
  if (input.authenticated && !input.authError) {
    logAuthRegression({ route: input.route, authenticated: true });
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(
      [
        "operation=file-auth",
        `route=${input.route}`,
        `authenticated=${input.authenticated}`,
        `authError=${input.authError}`,
      ].join(" "),
    );
    return;
  }

  if (input.authError) {
    console.error(
      [
        "operation=file-auth",
        `route=${input.route}`,
        `authenticated=${input.authenticated}`,
        `authError=${input.authError}`,
      ].join(" "),
    );
  }
}
