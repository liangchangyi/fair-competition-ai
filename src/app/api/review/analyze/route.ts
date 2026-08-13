import { NextResponse } from "next/server";
import {
  AuthSessionError,
  AUTH_SESSION_UNAVAILABLE_MESSAGE,
  UnauthenticatedError,
  requireAuthenticatedUserForReviewStart,
} from "@/lib/auth/require-authenticated-user";
import {
  PolicyReviewServiceError,
  executePolicyReview,
} from "@/lib/review/execute-policy-review";
import type {
  PolicyReviewAnalyzeRequest,
  PolicyReviewAnalyzeResponse,
  PolicyReviewErrorCode,
} from "@/types/policy-review";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

function logReviewStartAuth(input: {
  authenticated: boolean;
  authError: boolean;
  errorCode: PolicyReviewErrorCode | "ok";
}): void {
  const line = [
    "operation=policy-review-start",
    "stage=route_auth",
    `authenticated=${input.authenticated}`,
    `authError=${input.authError}`,
    `errorCode=${input.errorCode}`,
  ].join(" ");

  if (input.errorCode !== "ok") {
    console.error(line);
    return;
  }
  if (process.env.NODE_ENV === "development") {
    console.debug(line);
  }
}

function authFailure(
  code: Extract<
    PolicyReviewErrorCode,
    "REVIEW_UNAUTHENTICATED" | "REVIEW_AUTH_SESSION_ERROR"
  >,
  message: string,
  status: number,
): NextResponse<PolicyReviewAnalyzeResponse> {
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function POST(
  request: Request,
): Promise<NextResponse<PolicyReviewAnalyzeResponse>> {
  try {
    let auth;
    try {
      auth = await requireAuthenticatedUserForReviewStart();
      logReviewStartAuth({
        authenticated: true,
        authError: false,
        errorCode: "ok",
      });
    } catch (error: unknown) {
      if (error instanceof UnauthenticatedError) {
        logReviewStartAuth({
          authenticated: false,
          authError: false,
          errorCode: "REVIEW_UNAUTHENTICATED",
        });
        return authFailure(
          "REVIEW_UNAUTHENTICATED",
          "当前没有有效登录会话，请重新登录。",
          401,
        );
      }
      if (error instanceof AuthSessionError) {
        logReviewStartAuth({
          authenticated: false,
          authError: true,
          errorCode: "REVIEW_AUTH_SESSION_ERROR",
        });
        return authFailure(
          "REVIEW_AUTH_SESSION_ERROR",
          AUTH_SESSION_UNAVAILABLE_MESSAGE,
          503,
        );
      }
      logReviewStartAuth({
        authenticated: false,
        authError: true,
        errorCode: "REVIEW_UNKNOWN_ERROR",
      });
      throw error;
    }

    let body: PolicyReviewAnalyzeRequest;
    try {
      body = (await request.json()) as PolicyReviewAnalyzeRequest;
    } catch {
      return NextResponse.json(
        {
          ok: false,
          code: "REVIEW_TEXT_EMPTY",
          message: "请求格式无效",
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const result = await executePolicyReview({
      auth,
      policyName: body.policyName ?? "",
      issuingAuthority: body.issuingAuthority ?? "",
      policyType: body.policyType ?? "",
      policyText: body.policyText ?? "",
      requestKey: body.requestKey ?? "",
    });

    return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    if (error instanceof UnauthenticatedError) {
      logReviewStartAuth({
        authenticated: false,
        authError: false,
        errorCode: "REVIEW_UNAUTHENTICATED",
      });
      return authFailure(
        "REVIEW_UNAUTHENTICATED",
        "当前没有有效登录会话，请重新登录。",
        401,
      );
    }
    if (error instanceof AuthSessionError) {
      logReviewStartAuth({
        authenticated: false,
        authError: true,
        errorCode: "REVIEW_AUTH_SESSION_ERROR",
      });
      return authFailure(
        "REVIEW_AUTH_SESSION_ERROR",
        AUTH_SESSION_UNAVAILABLE_MESSAGE,
        503,
      );
    }
    if (error instanceof PolicyReviewServiceError) {
      return NextResponse.json(
        {
          ok: false,
          code: error.code,
          message: error.message,
          ...(error.task ? { task: error.task } : {}),
          ...(error.sources ? { sources: error.sources } : {}),
        },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }

    console.error(
      "operation=policy-review-start stage=route_auth authenticated=false authError=false errorCode=REVIEW_UNKNOWN_ERROR",
    );
    return NextResponse.json(
      {
        ok: false,
        code: "REVIEW_UNKNOWN_ERROR",
        message: "政策审查出现未知错误",
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
