import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  logFileAuthDiagnostic,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import {
  PolicyFileServiceError,
  uploadPolicyFile,
} from "@/lib/files/upload-policy-file";
import { POLICY_FILE_MAX_BYTES } from "@/types/policy-file";
import type {
  PolicyFileErrorCode,
  PolicyFileUploadResponse,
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
  extras?: { stage?: string; rpcCode?: string },
): NextResponse<PolicyFileUploadResponse> {
  const parts = [
    "operation=policy-file-upload-api",
    `code=${code}`,
    `status=${status}`,
  ];
  if (extras?.stage) parts.push(`stage=${extras.stage}`);
  if (extras?.rpcCode) parts.push(`rpcCode=${extras.rpcCode}`);
  console.error(parts.join(" "));
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function POST(
  request: Request,
): Promise<NextResponse<PolicyFileUploadResponse>> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    logFileAuthDiagnostic({
      route: "upload",
      authenticated: true,
      authError: false,
    });

    const formData = await request.formData();
    const reviewTaskIdRaw = formData.get("reviewTaskId");
    const reviewTaskId =
      typeof reviewTaskIdRaw === "string" && reviewTaskIdRaw.trim().length > 0
        ? reviewTaskIdRaw.trim()
        : null;

    const fileEntries = formData
      .getAll("file")
      .filter((entry) => entry instanceof File);
    if (fileEntries.length === 0) {
      return failure("FILE_MISSING", "请选择要上传的文件", 400);
    }
    if (fileEntries.length > 1) {
      return failure("FILE_UNKNOWN_ERROR", "一次只能上传一个文件", 400);
    }

    const file = fileEntries[0];
    if (file.size > POLICY_FILE_MAX_BYTES) {
      return failure("FILE_TOO_LARGE", "文件大小不能超过20MB", 400);
    }

    const uploaded = await uploadPolicyFile({
      supabase,
      user,
      file,
      reviewTaskId,
    });

    return NextResponse.json(
      { ok: true, file: uploaded },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logFileAuthDiagnostic({
        route: "upload",
        authenticated: false,
        authError: false,
      });
      return failure("FILE_UNAUTHENTICATED", error.message, 401);
    }
    if (error instanceof AuthSessionError) {
      logFileAuthDiagnostic({
        route: "upload",
        authenticated: false,
        authError: true,
      });
      return failure("FILE_AUTH_SESSION_ERROR", error.message, 401);
    }
    if (error instanceof PolicyFileServiceError) {
      return failure(error.code, error.message, error.status, {
        stage: error.stage,
        rpcCode: error.rpcCode,
      });
    }
    return failure("FILE_UNKNOWN_ERROR", "文件上传失败，请稍后重试", 500);
  }
}
