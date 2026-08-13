import { isTransientAuthTransportError } from "@/lib/auth/verified-claims";

export type AuthOperation = "sign-in" | "sign-up" | "sign-out";

export type AuthOperationErrorSeverity = "error" | "warning" | "info";

export interface AuthOperationErrorView {
  code: string;
  message: string;
  httpStatus?: number;
  retryable: boolean;
  severity: AuthOperationErrorSeverity;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message: unknown }).message;
    return typeof message === "string" ? message : "";
  }
  return "";
}

function readErrorStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = Number((error as { status: unknown }).status);
    return Number.isFinite(status) ? status : undefined;
  }
  return undefined;
}

function readErrorName(error: unknown): string {
  if (error instanceof Error) {
    return error.name;
  }
  if (typeof error === "object" && error !== null && "name" in error) {
    const name = (error as { name: unknown }).name;
    return typeof name === "string" ? name : "";
  }
  return "";
}

function isBrowserNetworkError(error: unknown, message: string): boolean {
  const normalized = message.toLowerCase();
  const name = readErrorName(error).toLowerCase();

  if (
    name === "networkerror" ||
    normalized.includes("networkerror when attempting to fetch") ||
    (normalized.includes("failed to fetch") && normalized.includes("offline")) ||
    normalized.includes("err_internet_disconnected") ||
    normalized.includes("the internet connection appears to be offline")
  ) {
    return true;
  }

  return false;
}

function isAuthServiceUnavailable(
  error: unknown,
  message: string,
  status?: number,
): boolean {
  if (status !== undefined && status >= 500 && status < 600) {
    return true;
  }

  if (isTransientAuthTransportError(error)) {
    return true;
  }

  const normalized = message.toLowerCase();
  const name = readErrorName(error).toLowerCase();

  if (
    name.includes("connecttimeouterror") ||
    normalized.includes("connect timeout") ||
    normalized.includes("connection timed out") ||
    normalized.includes("socket hang up") ||
    normalized.includes("econnreset") ||
    normalized.includes("etimedout") ||
    normalized.includes("enotfound") ||
    normalized.includes("eai_again") ||
    normalized.includes("service unavailable") ||
    (normalized.includes("fetch failed") && !isBrowserNetworkError(error, message))
  ) {
    return true;
  }

  return false;
}

function isRateLimited(message: string, status?: number): boolean {
  if (status === 429) {
    return true;
  }

  const normalized = message.toLowerCase();
  return (
    normalized.includes("rate limit") ||
    normalized.includes("too many requests") ||
    normalized.includes("too many") ||
    normalized.includes("over_request_rate_limit")
  );
}

function isInvalidLoginCredentials(message: string, status?: number): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("invalid login credentials") ||
    normalized.includes("invalid credentials") ||
    (status === 400 && normalized.includes("invalid"))
  );
}

function isEmailNotConfirmed(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("email not confirmed") ||
    normalized.includes("email_not_confirmed")
  );
}

function isSignUpConflict(message: string, status?: number): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("user already registered") ||
    normalized.includes("already been registered") ||
    normalized.includes("already exists") ||
    status === 422
  );
}

function isSignUpPasswordIssue(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("password") &&
    (normalized.includes("weak") ||
      normalized.includes("short") ||
      normalized.includes("least") ||
      normalized.includes("characters") ||
      normalized.includes("invalid"))
  );
}

function unavailableView(): AuthOperationErrorView {
  return {
    code: "AUTH_SERVICE_UNAVAILABLE",
    message: "认证服务暂时不可用，请稍后重试。",
    retryable: true,
    severity: "warning",
  };
}

function networkView(): AuthOperationErrorView {
  return {
    code: "AUTH_NETWORK_ERROR",
    message: "网络连接失败，请检查网络后重试。",
    retryable: true,
    severity: "warning",
  };
}

/** 登录输入校验。 */
export function validateAuthSignInInput(
  email: string,
  password: string,
): AuthOperationErrorView | null {
  const trimmedEmail = email.trim();

  if (trimmedEmail.length === 0) {
    return {
      code: "AUTH_INPUT_INVALID",
      message: "请输入有效的邮箱地址。",
      retryable: false,
      severity: "error",
    };
  }

  if (!EMAIL_PATTERN.test(trimmedEmail)) {
    return {
      code: "AUTH_INPUT_INVALID",
      message: "请输入有效的邮箱地址。",
      retryable: false,
      severity: "error",
    };
  }

  if (password.length === 0) {
    return {
      code: "AUTH_INPUT_INVALID",
      message: "请输入密码。",
      retryable: false,
      severity: "error",
    };
  }

  if (password.length < 8) {
    return {
      code: "AUTH_INPUT_INVALID",
      message: "密码至少需要8位。",
      retryable: false,
      severity: "error",
    };
  }

  return null;
}

/** 注册输入校验。 */
export function validateAuthSignUpInput(
  email: string,
  password: string,
): AuthOperationErrorView | null {
  const trimmedEmail = email.trim();

  if (trimmedEmail.length === 0) {
    return {
      code: "AUTH_SIGN_UP_INPUT_INVALID",
      message: "请输入有效的邮箱地址。",
      retryable: false,
      severity: "error",
    };
  }

  if (!EMAIL_PATTERN.test(trimmedEmail)) {
    return {
      code: "AUTH_SIGN_UP_INPUT_INVALID",
      message: "请输入有效的邮箱地址。",
      retryable: false,
      severity: "error",
    };
  }

  if (password.length === 0) {
    return {
      code: "AUTH_SIGN_UP_INPUT_INVALID",
      message: "请输入密码。",
      retryable: false,
      severity: "error",
    };
  }

  if (password.length < 8) {
    return {
      code: "AUTH_SIGN_UP_INPUT_INVALID",
      message: "密码至少需要8位。",
      retryable: false,
      severity: "error",
    };
  }

  return null;
}

/**
 * 将 Supabase Auth 或传输层错误映射为安全的前端提示。
 * 纯函数：不访问数据库、不读 Cookie、不写日志。
 */
export function mapAuthOperationError(
  error: unknown,
  operation: AuthOperation,
): AuthOperationErrorView {
  const message = readErrorMessage(error);
  const status = readErrorStatus(error);

  if (isBrowserNetworkError(error, message)) {
    return networkView();
  }

  if (isAuthServiceUnavailable(error, message, status)) {
    return unavailableView();
  }

  if (isRateLimited(message, status)) {
    if (operation === "sign-up") {
      return {
        code: "AUTH_SIGN_UP_RATE_LIMITED",
        message: "注册请求过于频繁，请稍后再试。",
        httpStatus: status,
        retryable: true,
        severity: "warning",
      };
    }
    return {
      code: "AUTH_RATE_LIMITED",
      message: "操作过于频繁，请稍后再试。",
      httpStatus: status,
      retryable: true,
      severity: "warning",
    };
  }

  if (operation === "sign-in") {
    if (isEmailNotConfirmed(message)) {
      return {
        code: "AUTH_EMAIL_NOT_CONFIRMED",
        message: "邮箱尚未完成确认，请先查看确认邮件。",
        httpStatus: status,
        retryable: false,
        severity: "warning",
      };
    }

    if (isInvalidLoginCredentials(message, status)) {
      return {
        code: "AUTH_INVALID_CREDENTIALS",
        message: "邮箱或密码错误，请重新输入。",
        httpStatus: status ?? 401,
        retryable: false,
        severity: "error",
      };
    }

    return {
      code: "AUTH_SIGN_IN_FAILED",
      message: "暂时无法登录，请稍后重试。",
      httpStatus: status,
      retryable: true,
      severity: "error",
    };
  }

  if (operation === "sign-up") {
    if (isSignUpConflict(message, status)) {
      return {
        code: "AUTH_SIGN_UP_CONFLICT",
        message: "该邮箱可能已注册，或暂时无法完成注册。可以尝试直接登录。",
        httpStatus: status,
        retryable: false,
        severity: "warning",
      };
    }

    if (isSignUpPasswordIssue(message)) {
      return {
        code: "AUTH_SIGN_UP_INPUT_INVALID",
        message: "密码不符合要求，请使用至少8位密码。",
        httpStatus: status,
        retryable: false,
        severity: "error",
      };
    }

    return {
      code: "AUTH_SIGN_UP_FAILED",
      message: "暂时无法完成注册，请稍后重试。",
      httpStatus: status,
      retryable: true,
      severity: "error",
    };
  }

  return {
    code: "AUTH_SIGN_OUT_FAILED",
    message: "暂时无法退出登录，请稍后重试。",
    httpStatus: status,
    retryable: true,
    severity: "warning",
  };
}

export const AUTH_SIGN_UP_CONFIRMATION_REQUIRED = {
  code: "AUTH_SIGN_UP_CONFIRMATION_REQUIRED",
  message: "注册申请已提交，请查看邮箱并完成确认。",
  severity: "info" as const,
};

export const AUTH_SIGN_OUT_LOCAL_SUCCESS = {
  code: "AUTH_SIGN_OUT_LOCAL_SUCCESS",
  message: "已退出当前设备。",
  severity: "info" as const,
};
