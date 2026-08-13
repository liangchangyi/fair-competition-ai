import "server-only";

import {
  assertRequestAuthenticated,
  getRequestAuth,
} from "@/lib/auth/request-auth";
import { logKnowledgeAdminCheck } from "@/lib/auth/knowledge-admin-check-log";
import {
  KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
  KNOWLEDGE_ADMIN_QUERY_NAMES,
} from "@/lib/auth/knowledge-admin-query-names";
import {
  AuthSessionError,
  UnauthenticatedError,
} from "@/lib/auth/require-authenticated-user";
import { classifyKnowledgeAdminRpcResult } from "@/lib/auth/classify-knowledge-admin-rpc-result";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";

export type AppRole = "knowledge_admin" | "user";

export type KnowledgeAdminCheckResult =
  | {
      ok: true;
      isAdmin: true;
    }
  | {
      ok: true;
      isAdmin: false;
    }
  | {
      ok: false;
      code: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE";
      message: string;
    }
  | {
      ok: false;
      code: "AUTH_SESSION_ERROR";
      message: string;
    }
  | {
      ok: false;
      code: "UNAUTHENTICATED";
      message: string;
    };

export type KnowledgeImportPermission =
  | {
      status: "unauthenticated";
      authenticated: false;
      canImport: false;
    }
  | {
      status: "auth_session_error";
      authenticated: false;
      canImport: false;
      message: string;
    }
  | {
      status: "check_unavailable";
      authenticated: true;
      canImport: false;
      message: string;
    }
  | {
      status: "ok";
      authenticated: true;
      canImport: boolean;
      roles: AppRole[];
    };

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

function unavailableResult(): Extract<
  KnowledgeAdminCheckResult,
  { ok: false; code: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE" }
> {
  return {
    ok: false,
    code: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
    message: KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
  };
}

async function loadAdminRoleViaFallback(
  supabase: Awaited<ReturnType<typeof getRequestAuth>>["supabase"],
): Promise<"admin" | "not-admin" | "unavailable"> {
  let result;
  try {
    result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_ADMIN_QUERY_NAMES.USER_ROLES_FALLBACK,
      query: (signal) =>
        supabase
          .from("user_roles")
          .select("role")
          .eq("role", "knowledge_admin")
          .limit(1)
          .retry(false)
          .abortSignal(signal),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      return "unavailable";
    }
    throw error;
  }

  if (result.error) {
    return "unavailable";
  }

  const rows = (result.data ?? []) as Array<{ role: string }>;
  return rows.some((row) => row.role === "knowledge_admin")
    ? "admin"
    : "not-admin";
}

/**
 * 当前用户是否为知识库管理员。
 * 成功时明确 isAdmin true/false；检查服务失败不得伪装成非管理员。
 */
export async function checkCurrentUserKnowledgeAdmin(): Promise<KnowledgeAdminCheckResult> {
  const startedAt = performance.now();

  try {
    const auth = await getRequestAuth();

    if (auth.authSessionUnavailable) {
      logKnowledgeAdminCheck({
        status: "unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "AUTH_SESSION_ERROR",
      });
      return {
        ok: false,
        code: "AUTH_SESSION_ERROR",
        message: "登录会话校验失败，请刷新页面后重试",
      };
    }

    try {
      assertRequestAuthenticated(auth);
    } catch (error: unknown) {
      if (error instanceof AuthSessionError) {
        logKnowledgeAdminCheck({
          status: "unavailable",
          durationMs: elapsedMs(startedAt),
          errorCode: "AUTH_SESSION_ERROR",
        });
        return {
          ok: false,
          code: "AUTH_SESSION_ERROR",
          message: "登录会话校验失败，请刷新页面后重试",
        };
      }
      if (error instanceof UnauthenticatedError) {
        logKnowledgeAdminCheck({
          status: "unauthenticated",
          durationMs: elapsedMs(startedAt),
        });
        return {
          ok: false,
          code: "UNAUTHENTICATED",
          message: "请先登录后再访问知识库管理功能",
        };
      }
      throw error;
    }

    const { supabase } = auth;

    let rpcResult;
    try {
      rpcResult = await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_ADMIN_QUERY_NAMES.ADMIN_RPC,
        query: (signal) =>
          supabase
            .rpc("is_knowledge_admin")
            .retry(false)
            .abortSignal(signal),
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        logKnowledgeAdminCheck({
          status: "unavailable",
          durationMs: elapsedMs(startedAt),
          errorCode: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
        });
        return unavailableResult();
      }
      throw error;
    }

    const classification = classifyKnowledgeAdminRpcResult(rpcResult);

    if (classification === "admin" || classification === "not-admin") {
      logKnowledgeAdminCheck({
        status: classification === "admin" ? "admin" : "not-admin",
        durationMs: elapsedMs(startedAt),
      });
      return classification === "admin"
        ? { ok: true, isAdmin: true }
        : { ok: true, isAdmin: false };
    }

    if (classification === "fallback") {
      const fallback = await loadAdminRoleViaFallback(supabase);
      if (fallback === "unavailable") {
        logKnowledgeAdminCheck({
          status: "unavailable",
          durationMs: elapsedMs(startedAt),
          errorCode: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
        });
        return unavailableResult();
      }
      logKnowledgeAdminCheck({
        status: fallback === "admin" ? "admin" : "not-admin",
        durationMs: elapsedMs(startedAt),
      });
      return fallback === "admin"
        ? { ok: true, isAdmin: true }
        : { ok: true, isAdmin: false };
    }

    logKnowledgeAdminCheck({
      status: "unavailable",
      durationMs: elapsedMs(startedAt),
      errorCode: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
    });
    return unavailableResult();
  } catch {
    logKnowledgeAdminCheck({
      status: "unavailable",
      durationMs: elapsedMs(startedAt),
      errorCode: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
    });
    return unavailableResult();
  }
}

/** @deprecated 使用 checkCurrentUserKnowledgeAdmin；保留别名避免遗漏调用方。 */
export async function isCurrentUserKnowledgeAdmin(): Promise<KnowledgeAdminCheckResult> {
  return checkCurrentUserKnowledgeAdmin();
}

export async function getKnowledgeImportPermission(): Promise<KnowledgeImportPermission> {
  const result = await checkCurrentUserKnowledgeAdmin();

  if (!result.ok) {
    if (result.code === "UNAUTHENTICATED") {
      return {
        status: "unauthenticated",
        authenticated: false,
        canImport: false,
      };
    }
    if (result.code === "AUTH_SESSION_ERROR") {
      return {
        status: "auth_session_error",
        authenticated: false,
        canImport: false,
        message: result.message,
      };
    }
    return {
      status: "check_unavailable",
      authenticated: true,
      canImport: false,
      message: result.message,
    };
  }

  return {
    status: "ok",
    authenticated: true,
    canImport: result.isAdmin,
    roles: result.isAdmin ? ["knowledge_admin"] : ["user"],
  };
}
