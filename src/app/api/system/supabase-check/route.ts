import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  logAuthRegression,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import { MissingSupabaseEnvError } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

type SupabaseCheckSuccess = {
  connected: true;
  authenticated: true;
  status: string;
  checkedAt: string;
};

type SupabaseCheckFailure = {
  connected: false;
  authenticated: false;
  code:
    | "SUPABASE_UNAUTHENTICATED"
    | "SUPABASE_CONFIG_MISSING"
    | "SUPABASE_TABLE_MISSING"
    | "SUPABASE_RLS_DENIED"
    | "SUPABASE_QUERY_INVALID"
    | "SUPABASE_NETWORK_ERROR"
    | "SUPABASE_UNKNOWN_ERROR";
  error: string;
  status?: number;
};

type SupabaseCheckResponse = SupabaseCheckSuccess | SupabaseCheckFailure;

type SafeSupabaseFailure = Extract<SupabaseCheckFailure, { connected: false }>;

function logSafeFailure(failure: SafeSupabaseFailure): void {
  console.error(
    `operation=supabase-health-check code=${failure.code} status=${failure.status ?? 500}`,
  );
}

function failure(
  code: SafeSupabaseFailure["code"],
  error: string,
  status?: number,
): NextResponse<SupabaseCheckFailure> {
  const response: SupabaseCheckFailure = {
    connected: false,
    authenticated: false,
    code,
    error,
    status,
  };
  logSafeFailure(response);
  return NextResponse.json(response, {
    status: status ?? 500,
    headers: NO_STORE_HEADERS,
  });
}

function mapQueryFailure(
  code: string | undefined,
  message: string | undefined,
): SafeSupabaseFailure {
  const normalized = message?.toLowerCase() ?? "";

  if (code === "PGRST205" || code === "42P01") {
    return {
      connected: false,
      authenticated: false,
      code: "SUPABASE_TABLE_MISSING",
      error: "system_health表不存在，请确认已执行001_system_health.sql",
      status: 500,
    };
  }

  if (code === "42501" || normalized.includes("row-level security")) {
    return {
      connected: false,
      authenticated: false,
      code: "SUPABASE_RLS_DENIED",
      error: "当前登录用户无权读取system_health表",
      status: 403,
    };
  }

  if (
    code === "42703" ||
    code === "PGRST204" ||
    normalized.includes("column") ||
    normalized.includes("schema cache")
  ) {
    return {
      connected: false,
      authenticated: false,
      code: "SUPABASE_QUERY_INVALID",
      error: "数据库健康检查查询与当前表结构不一致",
      status: 500,
    };
  }

  if (
    normalized.includes("fetch") ||
    normalized.includes("network") ||
    normalized.includes("connection")
  ) {
    return {
      connected: false,
      authenticated: false,
      code: "SUPABASE_NETWORK_ERROR",
      error: "无法连接Supabase项目，请检查网络和项目配置",
      status: 503,
    };
  }

  return {
    connected: false,
    authenticated: false,
    code: "SUPABASE_UNKNOWN_ERROR",
    error: "数据库检查失败，请查看安全错误代码",
    status: 500,
  };
}

export async function GET(): Promise<NextResponse<SupabaseCheckResponse>> {
  try {
    const { supabase } = await requireAuthenticatedUser();
    logAuthRegression({ route: "supabase-check", authenticated: true });

    const { data, error } = await supabase
      .from("system_health")
      .select("id, status")
      .limit(1)
      .maybeSingle();

    if (error) {
      const mapped = mapQueryFailure(error.code, error.message);
      return failure(mapped.code, mapped.error, mapped.status);
    }

    if (!data) {
      return failure(
        "SUPABASE_TABLE_MISSING",
        "system_health表不存在，请确认已执行001_system_health.sql",
        500,
      );
    }

    return NextResponse.json(
      {
        connected: true,
        authenticated: true,
        status: data.status,
        checkedAt: new Date().toISOString(),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logAuthRegression({ route: "supabase-check", authenticated: false });
      return failure(
        "SUPABASE_UNAUTHENTICATED",
        "登录状态已失效，请重新登录",
        401,
      );
    }

    if (error instanceof AuthSessionError) {
      return failure(
        "SUPABASE_UNKNOWN_ERROR",
        "登录会话校验失败，请刷新页面后重试",
        503,
      );
    }

    if (error instanceof MissingSupabaseEnvError) {
      return failure(
        "SUPABASE_CONFIG_MISSING",
        "Supabase环境变量未正确加载",
        500,
      );
    }

    if (error instanceof TypeError) {
      return failure(
        "SUPABASE_NETWORK_ERROR",
        "无法连接Supabase项目，请检查网络和项目配置",
        503,
      );
    }

    return failure(
      "SUPABASE_UNKNOWN_ERROR",
      "数据库检查失败，请查看安全错误代码",
      500,
    );
  }
}
