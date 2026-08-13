import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  logFileAuthDiagnostic,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import { linkPolicyFileToReview } from "@/lib/files/policy-file-service";
import { PolicyFileServiceError } from "@/lib/files/upload-policy-file";
import type {
  PolicyFileErrorCode,
  PolicyFileLinkResult,
} from "@/types/policy-file";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

type RouteContext = {
  params: Promise<{ fileId: string }>;
};

type LinkBody = {
  reviewTaskId?: unknown;
};

function failure(
  code: PolicyFileErrorCode,
  message: string,
  status: number,
): NextResponse<PolicyFileLinkResult> {
  console.error(`operation=policy-file-link-api code=${code} status=${status}`);
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<NextResponse<PolicyFileLinkResult>> {
  try {
    const auth = await requireAuthenticatedUser();
    logFileAuthDiagnostic({
      route: "link-review",
      authenticated: true,
      authError: false,
    });

    const { fileId } = await context.params;
    if (!fileId || !/^[0-9a-f-]{36}$/i.test(fileId)) {
      return failure("FILE_NOT_FOUND", "文件不存在", 404);
    }

    const body = (await request.json()) as LinkBody;
    const reviewTaskId =
      typeof body.reviewTaskId === "string" ? body.reviewTaskId.trim() : "";

    if (!reviewTaskId || !/^[0-9a-f-]{36}$/i.test(reviewTaskId)) {
      return failure(
        "FILE_REVIEW_TASK_NOT_FOUND",
        "关联的审查任务不存在或无权访问",
        404,
      );
    }

    const file = await linkPolicyFileToReview(auth, { fileId, reviewTaskId });
    return NextResponse.json(
      { ok: true, file },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logFileAuthDiagnostic({
        route: "link-review",
        authenticated: false,
        authError: false,
      });
      return failure("FILE_UNAUTHENTICATED", error.message, 401);
    }
    if (error instanceof AuthSessionError) {
      logFileAuthDiagnostic({
        route: "link-review",
        authenticated: false,
        authError: true,
      });
      return failure("FILE_AUTH_SESSION_ERROR", error.message, 401);
    }
    if (error instanceof PolicyFileServiceError) {
      return failure(error.code, error.message, error.status);
    }
    return failure(
      "FILE_METADATA_UPDATE_FAILED",
      "文件关联失败，请稍后重试",
      500,
    );
  }
}
