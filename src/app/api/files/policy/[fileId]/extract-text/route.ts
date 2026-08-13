import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  logFileAuthDiagnostic,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import {
  extractPolicyText,
  PolicyTextExtractError,
  type PolicyTextExtractSuccess,
} from "@/lib/files/extract-policy-text";
import type { PolicyFile } from "@/types/policy-file";
import type { PolicyFileExtractionErrorCode } from "@/types/policy-file-extraction";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

type RouteContext = {
  params: Promise<{ fileId: string }>;
};

type ExtractErrorBody = {
  ok: false;
  error: {
    code: PolicyFileExtractionErrorCode;
    message: string;
  };
  file?: PolicyFile;
};

function failure(
  code: PolicyFileExtractionErrorCode,
  message: string,
  status: number,
  file?: PolicyFile,
): NextResponse<ExtractErrorBody> {
  console.error(
    `operation=policy-file-extract stage=build_response type=unknown errorCode=${code}`,
  );
  return NextResponse.json(
    file
      ? { ok: false, error: { code, message }, file }
      : { ok: false, error: { code, message } },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse<PolicyTextExtractSuccess | ExtractErrorBody>> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    logFileAuthDiagnostic({
      route: "extract-text",
      authenticated: true,
      authError: false,
    });

    const { fileId } = await context.params;
    if (
      !fileId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        fileId,
      )
    ) {
      return failure("FILE_EXTRACT_NOT_FOUND", "文件不存在或无权访问", 404);
    }

    // 不读取请求体：禁止客户端提交 object_path / 正文 / 用户标识
    const result = await extractPolicyText({ supabase, user, fileId });
    return NextResponse.json(result, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logFileAuthDiagnostic({
        route: "extract-text",
        authenticated: false,
        authError: false,
      });
      return failure("FILE_EXTRACT_UNAUTHENTICATED", error.message, 401);
    }
    if (error instanceof AuthSessionError) {
      logFileAuthDiagnostic({
        route: "extract-text",
        authenticated: false,
        authError: true,
      });
      return failure(
        "FILE_EXTRACT_AUTH_SESSION_ERROR",
        "登录会话校验失败，请刷新页面后重试",
        401,
      );
    }
    if (error instanceof PolicyTextExtractError) {
      return failure(error.code, error.message, error.status, error.file);
    }
    return failure(
      "FILE_EXTRACT_UNKNOWN_ERROR",
      "文件已保存，但正文解析发生未知异常。",
      500,
    );
  }
}
