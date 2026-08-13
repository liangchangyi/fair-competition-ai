import "server-only";

export type AuthOperationLogStatus =
  | "success"
  | "invalid-input"
  | "invalid-credentials"
  | "rate-limited"
  | "unavailable"
  | "failed";

/** 登录/注册/退出安全日志（禁止记录邮箱、密码与原始错误）。 */
export function logAuthOperation(input: {
  operation: "auth-sign-in" | "auth-sign-up" | "auth-sign-out";
  status: AuthOperationLogStatus;
  errorCode?: string;
  durationMs: number;
}): void {
  const parts = [
    `operation=${input.operation}`,
    `status=${input.status}`,
    `durationMs=${input.durationMs}`,
  ];

  if (input.errorCode) {
    parts.push(`errorCode=${input.errorCode}`);
  }

  const line = parts.join(" ");

  if (input.status === "success") {
    if (process.env.NODE_ENV === "development") {
      console.debug(line);
    }
    return;
  }

  if (input.status === "unavailable") {
    console.warn(line);
    return;
  }

  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}

export function authLogStatusFromErrorCode(code: string): AuthOperationLogStatus {
  if (code === "AUTH_INPUT_INVALID" || code === "AUTH_SIGN_UP_INPUT_INVALID") {
    return "invalid-input";
  }
  if (code === "AUTH_INVALID_CREDENTIALS") {
    return "invalid-credentials";
  }
  if (
    code === "AUTH_RATE_LIMITED" ||
    code === "AUTH_SIGN_UP_RATE_LIMITED"
  ) {
    return "rate-limited";
  }
  if (
    code === "AUTH_SERVICE_UNAVAILABLE" ||
    code === "AUTH_NETWORK_ERROR"
  ) {
    return "unavailable";
  }
  return "failed";
}
