import {
  KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
  KNOWLEDGE_ADMIN_REQUIRED_MESSAGE,
} from "@/lib/auth/knowledge-admin-query-names";
import type { KnowledgeAdminCheckResult } from "@/lib/auth/roles";

export type KnowledgeAdminHttpDenial = {
  status: 401 | 403 | 503;
  code:
    | "UNAUTHENTICATED"
    | "AUTH_SESSION_ERROR"
    | "KNOWLEDGE_ADMIN_REQUIRED"
    | "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE";
  message: string;
};

/**
 * 将管理员检查结果映射为管理 API 拒绝响应。
 * 返回 null 表示已确认管理员，可继续业务。
 */
export function resolveKnowledgeAdminHttpDenial(
  result: KnowledgeAdminCheckResult,
): KnowledgeAdminHttpDenial | null {
  if (result.ok) {
    if (result.isAdmin) {
      return null;
    }
    return {
      status: 403,
      code: "KNOWLEDGE_ADMIN_REQUIRED",
      message: KNOWLEDGE_ADMIN_REQUIRED_MESSAGE,
    };
  }

  if (result.code === "UNAUTHENTICATED") {
    return {
      status: 401,
      code: "UNAUTHENTICATED",
      message: result.message,
    };
  }

  if (result.code === "AUTH_SESSION_ERROR") {
    return {
      status: 503,
      code: "AUTH_SESSION_ERROR",
      message: result.message,
    };
  }

  return {
    status: 503,
    code: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
    message: result.message || KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
  };
}
