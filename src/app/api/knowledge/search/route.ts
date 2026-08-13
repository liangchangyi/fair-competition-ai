import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import {
  KnowledgeSearchServiceError,
  searchKnowledgeChunks,
} from "@/lib/knowledge/semantic-search";
import type {
  KnowledgeSearchError,
  KnowledgeSearchRequest,
  KnowledgeSearchResponse,
} from "@/types/knowledge-search";

function logSearchSuccess(resultCount: number): void {
  console.error(
    `operation=knowledge-semantic-search resultCount=${resultCount} status=success`,
  );
}

function logSearchFailure(code: string): void {
  console.error(
    `operation=knowledge-semantic-search code=${code} status=failed`,
  );
}

export async function POST(
  request: Request,
): Promise<NextResponse<KnowledgeSearchResponse>> {
  try {
    try {
      await requireAuthenticatedUser();
    } catch (error: unknown) {
      if (
        error instanceof UnauthenticatedError ||
        error instanceof AuthSessionError
      ) {
        logSearchFailure("SEARCH_UNAUTHENTICATED");
        return NextResponse.json(
          {
            ok: false,
            code: "SEARCH_UNAUTHENTICATED",
            message:
              error instanceof AuthSessionError
                ? "登录会话校验失败，请刷新页面后重试"
                : "请先登录后再进行语义检索",
          },
          { status: 401 },
        );
      }
      throw error;
    }

    let body: KnowledgeSearchRequest;
    try {
      body = (await request.json()) as KnowledgeSearchRequest;
    } catch {
      logSearchFailure("SEARCH_INVALID_FILTER");
      return NextResponse.json(
        {
          ok: false,
          code: "SEARCH_INVALID_FILTER",
          message: "请求格式无效",
        },
        { status: 400 },
      );
    }

    const result = await searchKnowledgeChunks({
      query: body.query ?? "",
      matchCount: body.matchCount,
      minSimilarity: body.minSimilarity,
      filters: body.filters,
    });

    logSearchSuccess(result.meta.resultCount);
    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof KnowledgeSearchServiceError) {
      logSearchFailure(error.code);
      const payload: KnowledgeSearchError = {
        ok: false,
        code: error.code,
        message: error.message,
      };
      return NextResponse.json(payload, { status: error.status });
    }

    logSearchFailure("SEARCH_UNKNOWN_ERROR");
    return NextResponse.json(
      {
        ok: false,
        code: "SEARCH_UNKNOWN_ERROR",
        message: "语义检索出现未知错误",
      },
      { status: 500 },
    );
  }
}
