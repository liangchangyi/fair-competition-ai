import { isKnowledgeAdminRpcFallbackError } from "@/lib/auth/is-knowledge-admin-rpc-fallback-error";
import type { ReadOnlyPostgrestResult } from "@/lib/supabase/execute-read-only-query";

export type KnowledgeAdminRpcClassification =
  | "admin"
  | "not-admin"
  | "fallback"
  | "unavailable";

/**
 * 解释 is_knowledge_admin RPC 结果。
 * 仅在已知 RPC 缺失/schema cache 错误时允许 fallback。
 */
export function classifyKnowledgeAdminRpcResult(
  rpcResult: ReadOnlyPostgrestResult,
): KnowledgeAdminRpcClassification {
  if (!rpcResult.error && typeof rpcResult.data === "boolean") {
    return rpcResult.data ? "admin" : "not-admin";
  }

  if (
    rpcResult.error &&
    isKnowledgeAdminRpcFallbackError(rpcResult.error, rpcResult.status)
  ) {
    return "fallback";
  }

  return "unavailable";
}
