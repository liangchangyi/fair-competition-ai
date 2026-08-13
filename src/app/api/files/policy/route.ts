import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  logFileAuthDiagnostic,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import { listPolicyFiles } from "@/lib/files/policy-file-service";
import { PolicyFileServiceError } from "@/lib/files/upload-policy-file";
import type {
  PolicyFileErrorCode,
  PolicyFileListResult,
} from "@/types/policy-file";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

function failure(
  code: PolicyFileErrorCode,
  message: string,
  status: number,
): NextResponse<PolicyFileListResult> {
  console.error(`operation=policy-file-list-api code=${code} status=${status}`);
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function GET(
  request: Request,
): Promise<NextResponse<PolicyFileListResult>> {
  try {
    const auth = await requireAuthenticatedUser();
    logFileAuthDiagnostic({
      route: "list",
      authenticated: true,
      authError: false,
    });

    const { searchParams } = new URL(request.url);
    const reviewTaskId = searchParams.get("reviewTaskId");

    const files = await listPolicyFiles(auth, {
      reviewTaskId:
        reviewTaskId && reviewTaskId.trim().length > 0
          ? reviewTaskId.trim()
          : null,
    });

    return NextResponse.json(
      { ok: true, files },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logFileAuthDiagnostic({
        route: "list",
        authenticated: false,
        authError: false,
      });
      return failure("FILE_UNAUTHENTICATED", error.message, 401);
    }
    if (error instanceof AuthSessionError) {
      logFileAuthDiagnostic({
        route: "list",
        authenticated: false,
        authError: true,
      });
      return failure("FILE_AUTH_SESSION_ERROR", error.message, 401);
    }
    if (error instanceof PolicyFileServiceError) {
      return failure(error.code, error.message, error.status);
    }
    return failure("FILE_UNKNOWN_ERROR", "文件列表读取失败", 500);
  }
}
