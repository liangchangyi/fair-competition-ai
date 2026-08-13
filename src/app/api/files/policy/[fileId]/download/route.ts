import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  logFileAuthDiagnostic,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import { buildAttachmentContentDisposition } from "@/lib/files/content-disposition";
import { downloadPolicyFileBytes } from "@/lib/files/policy-file-service";
import { PolicyFileServiceError } from "@/lib/files/upload-policy-file";
import type { PolicyFileErrorCode } from "@/types/policy-file";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type RouteContext = {
  params: Promise<{ fileId: string }>;
};

type DownloadErrorBody = {
  ok: false;
  code: PolicyFileErrorCode;
  message: string;
};

function failure(
  code: PolicyFileErrorCode,
  message: string,
  status: number,
): NextResponse<DownloadErrorBody> {
  console.error(
    `operation=policy-file-download-api code=${code} status=${status}`,
  );
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<Response> {
  try {
    const auth = await requireAuthenticatedUser();
    logFileAuthDiagnostic({
      route: "download",
      authenticated: true,
      authError: false,
    });

    const { fileId } = await context.params;
    if (!fileId || !/^[0-9a-f-]{36}$/i.test(fileId)) {
      return failure("FILE_NOT_FOUND", "文件不存在", 404);
    }

    const file = await downloadPolicyFileBytes(auth, fileId);
    const contentDisposition = buildAttachmentContentDisposition(
      file.originalFilename,
    );

    console.error("operation=policy-file-download-api stage=proxy status=ok");

    return new NextResponse(Buffer.from(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.sizeBytes),
        "Content-Disposition": contentDisposition,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logFileAuthDiagnostic({
        route: "download",
        authenticated: false,
        authError: false,
      });
      return failure("FILE_UNAUTHENTICATED", error.message, 401);
    }
    if (error instanceof AuthSessionError) {
      logFileAuthDiagnostic({
        route: "download",
        authenticated: false,
        authError: true,
      });
      return failure("FILE_AUTH_SESSION_ERROR", error.message, 401);
    }
    if (error instanceof PolicyFileServiceError) {
      return failure(error.code, error.message, error.status);
    }
    return failure("FILE_DOWNLOAD_FAILED", "文件下载失败，请稍后重试", 500);
  }
}
