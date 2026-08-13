import "server-only";

/**
 * 兼容旧导入路径：统一转发到唯一认证入口。
 */
export {
  AuthSessionError,
  AUTH_SESSION_UNAVAILABLE_MESSAGE,
  HISTORY_DATA_UNAVAILABLE_MESSAGE,
  HISTORY_DETAIL_LOAD_ERROR_MESSAGE,
  UnauthenticatedError,
  logAuthRegression,
  logFileAuthDiagnostic,
  requireAuthenticatedUser,
  requireAuthenticatedUserForReviewStart,
  type AuthenticatedUserContext,
} from "@/lib/auth/require-authenticated-user";

export {
  assertRequestAuthenticated,
  getRequestAuth,
  type AuthenticatedPrincipal,
  type RequestAuthResult,
} from "@/lib/auth/request-auth";

/** @deprecated 使用 AuthenticatedUserContext */
export type { AuthenticatedUserContext as AuthenticatedRequestContext } from "@/lib/auth/require-authenticated-user";
