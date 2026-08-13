import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readAuthenticatedSubject } from "@/lib/auth/verified-claims";
import {
  getSupabasePublicEnv,
  MissingSupabaseEnvError,
} from "@/lib/supabase/env";
import type { AppDatabase } from "@/lib/supabase/database-types";

const PROTECTED_PREFIXES = [
  "/chat",
  "/review",
  "/knowledge",
  "/history",
  "/settings",
] as const;

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Server Action POST：禁止中间件重定向，否则客户端会收到 HTML 而非 RSC 载荷。 */
function isNextServerActionRequest(request: NextRequest): boolean {
  if (request.method !== "POST") {
    return false;
  }
  return (
    request.headers.has("next-action") ||
    request.headers.has("Next-Action")
  );
}

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

const PROXY_CLAIMS_TIMEOUT_MS = 3_000;

async function loadProxyClaims(
  supabase: ReturnType<typeof createServerClient<AppDatabase>>,
): Promise<{
  data: Awaited<ReturnType<typeof supabase.auth.getClaims>>["data"];
  error: Awaited<ReturnType<typeof supabase.auth.getClaims>>["error"];
  timedOut: boolean;
}> {
  try {
    const result = await Promise.race([
      supabase.auth.getClaims(),
      new Promise<never>((_, reject) => {
        setTimeout(
          () => reject(new Error("PROXY_AUTH_TIMEOUT")),
          PROXY_CLAIMS_TIMEOUT_MS,
        );
      }),
    ]);
    return { data: result.data, error: result.error, timedOut: false };
  } catch {
    return { data: null, error: null, timedOut: true };
  }
}

function readAuthenticatedSubjectFromProxyClaims(
  claims: Record<string, unknown> | undefined,
): string | null {
  return readAuthenticatedSubject(claims);
}

function logProxyAuth(input: {
  status: "ok" | "failed";
  durationMs: number;
}): void {
  const line = [
    "operation=proxy-auth",
    "method=getClaims",
    `status=${input.status}`,
    `durationMs=${input.durationMs}`,
  ].join(" ");

  if (input.status === "failed") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}

function copyRefreshedCookies(
  source: NextResponse,
  target: NextResponse,
): NextResponse {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  return target;
}

function redirectToLogin(
  request: NextRequest,
  supabaseResponse: NextResponse,
): NextResponse {
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = "/login";
  redirectUrl.search = "";
  return copyRefreshedCookies(
    supabaseResponse,
    NextResponse.redirect(redirectUrl),
  );
}

function redirectToHome(
  request: NextRequest,
  supabaseResponse: NextResponse,
): NextResponse {
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = "/";
  redirectUrl.search = "";
  return copyRefreshedCookies(
    supabaseResponse,
    NextResponse.redirect(redirectUrl),
  );
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const pathname = request.nextUrl.pathname;

  let url: string;
  let publishableKey: string;
  try {
    ({ url, publishableKey } = getSupabasePublicEnv());
  } catch (error: unknown) {
    if (error instanceof MissingSupabaseEnvError && isProtectedPath(pathname)) {
      return redirectToLogin(request, supabaseResponse);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient<AppDatabase>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value);
        });
      },
    },
  });

  // 不得在此与 createServerClient 之间插入其他逻辑（官方 SSR 要求）。
  // 使用 getClaims 验证 JWT 并触发令牌刷新；审查启动 API 复用 claims，不再调用 getUser()。
  const claimsStarted = performance.now();
  const { data, error, timedOut } = await loadProxyClaims(supabase);
  const durationMs = elapsedMs(claimsStarted);

  if (timedOut || error) {
    logProxyAuth({ status: "failed", durationMs });
    // 临时网络/验签失败：不强制登出，由审查启动 API 通过 claims 再次校验
    return supabaseResponse;
  }

  logProxyAuth({ status: "ok", durationMs });

  const authenticatedSubject = readAuthenticatedSubjectFromProxyClaims(
    data?.claims as Record<string, unknown> | undefined,
  );

  // Server Action 必须拿到 text/x-component；重定向成 HTML 会触发
  // “An unexpected response was received from the server.”
  if (isNextServerActionRequest(request)) {
    return supabaseResponse;
  }

  if (isProtectedPath(pathname) && !authenticatedSubject) {
    return redirectToLogin(request, supabaseResponse);
  }

  if (pathname === "/login" && authenticatedSubject) {
    return redirectToHome(request, supabaseResponse);
  }

  return supabaseResponse;
}
