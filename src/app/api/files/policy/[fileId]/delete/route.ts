import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  logFileAuthDiagnostic,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import { deletePolicyFile } from "@/lib/files/policy-file-service";
import { PolicyFileServiceError } from "@/lib/files/upload-policy-file";
import type {
  PolicyFileDeleteResult,
  PolicyFileErrorCode,
} from "@/types/policy-file";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

type RouteContext = {
  params: Promise<{ fileId: string }>;
};

function failure(
  code: PolicyFileErrorCode,
  message: string,
  status: number,
): NextResponse<PolicyFileDeleteResult> {
  console.error(
    `operation=policy-file-delete-api code=${code} status=${status}`,
  );
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: NO_STORE_HEADERS },
  );
}

/**
 * DELETE 放在子路径，避免与 extract-text / download / link-review
 * 在同一 [fileId] 段同时存在 route.ts 时，子路由被错误匹配为 HTML 404。
 */
export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse<PolicyFileDeleteResult>> {
  try {
    const auth = await requireAuthenticatedUser();
    logFileAuthDiagnostic({
      route: "delete",
      authenticated: true,
      authError: false,
    });

    const { fileId } = await context.params;
    if (!fileId || !/^[0-9a-f-]{36}$/i.test(fileId)) {
      return failure("FILE_NOT_FOUND", "文件不存在", 404);
    }

    await deletePolicyFile(auth, fileId);
    return NextResponse.json(
      { ok: true },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logFileAuthDiagnostic({
        route: "delete",
        authenticated: false,
        authError: false,
      });
      return failure("FILE_UNAUTHENTICATED", error.message, 401);
    }
    if (error instanceof AuthSessionError) {
      logFileAuthDiagnostic({
        route: "delete",
        authenticated: false,
        authError: true,
      });
      return failure("FILE_AUTH_SESSION_ERROR", error.message, 401);
    }
    if (error instanceof PolicyFileServiceError) {
      return failure(error.code, error.message, error.status);
    }
    return failure("FILE_DELETE_FAILED", "文件删除失败，请稍后重试", 500);
  }
}
