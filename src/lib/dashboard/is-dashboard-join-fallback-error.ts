import { isTransientReadOnlyFailure } from "@/lib/http/is-transient-transport-error";

type PostgrestLikeError = {
  code?: string;
  message?: string;
};

/**
 * Dashboard 待办联表失败时，仅关系/schema 兼容性问题允许进入 payload+task fallback。
 * 临时传输错误由只读工具重试；耗尽后不得 fallback。
 */
export function isDashboardJoinFallbackError(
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

  if (code === "PGRST200" || code === "PGRST201") {
    return true;
  }

  if (message.includes("could not find a relationship")) {
    return true;
  }

  if (message.includes("relationship") && message.includes("schema cache")) {
    return true;
  }

  return false;
}
