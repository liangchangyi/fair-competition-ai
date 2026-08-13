import { isTransientReadOnlyFailure } from "@/lib/http/is-transient-transport-error";

type PostgrestLikeError = {
  code?: string;
  message?: string;
};

/**
 * 仅 RPC 不存在 / schema cache 未识别时允许 user_roles fallback。
 * 临时传输错误不得进入 fallback。
 */
export function isKnowledgeAdminRpcFallbackError(
  error: PostgrestLikeError | null | undefined,
  httpStatus?: number,
): boolean {
  if (!error) {
    return false;
  }

  if (isTransientReadOnlyFailure(error, httpStatus)) {
    return false;
  }

  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "42883") {
    return true;
  }

  if (
    message.includes("is_knowledge_admin") &&
    (message.includes("does not exist") ||
      message.includes("could not find the function") ||
      message.includes("schema cache"))
  ) {
    return true;
  }

  if (
    message.includes("could not find the function") &&
    message.includes("schema cache")
  ) {
    return true;
  }

  return false;
}
