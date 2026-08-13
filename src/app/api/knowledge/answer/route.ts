import { NextResponse } from "next/server";
import {
  AuthSessionError,
  UnauthenticatedError,
  requireAuthenticatedUser,
} from "@/lib/auth/require-authenticated-user";
import {
  KnowledgeAnswerServiceError,
  answerKnowledgeQuestion,
  logKnowledgeAnswerFailure,
  logKnowledgeAnswerSuccess,
} from "@/lib/knowledge/answer-question";
import type {
  KnowledgeAnswerRequest,
  KnowledgeAnswerResponse,
} from "@/types/knowledge-answer";

export async function POST(
  request: Request,
): Promise<NextResponse<KnowledgeAnswerResponse>> {
  try {
    try {
      await requireAuthenticatedUser();
    } catch (error: unknown) {
      if (
        error instanceof UnauthenticatedError ||
        error instanceof AuthSessionError
      ) {
        logKnowledgeAnswerFailure("ANSWER_UNAUTHENTICATED");
        return NextResponse.json(
          {
            ok: false,
            code: "ANSWER_UNAUTHENTICATED",
            message:
              error instanceof AuthSessionError
                ? "登录会话校验失败，请刷新页面后重试"
                : "请先登录后再进行知识问答",
          },
          { status: 401 },
        );
      }
      throw error;
    }

    let body: KnowledgeAnswerRequest;
    try {
      body = (await request.json()) as KnowledgeAnswerRequest;
    } catch {
      logKnowledgeAnswerFailure("ANSWER_QUESTION_EMPTY");
      return NextResponse.json(
        {
          ok: false,
          code: "ANSWER_QUESTION_EMPTY",
          message: "请求格式无效",
        },
        { status: 400 },
      );
    }

    const result = await answerKnowledgeQuestion({
      question: body.question ?? "",
    });

    logKnowledgeAnswerSuccess(result.meta, result.answer.status);
    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof KnowledgeAnswerServiceError) {
      logKnowledgeAnswerFailure(error.code);
      return NextResponse.json(
        {
          ok: false,
          code: error.code,
          message: error.message,
          ...(error.sources ? { sources: error.sources } : {}),
          ...(error.meta ? { meta: error.meta } : {}),
        },
        { status: error.status },
      );
    }

    logKnowledgeAnswerFailure("ANSWER_UNKNOWN_ERROR");
    return NextResponse.json(
      {
        ok: false,
        code: "ANSWER_UNKNOWN_ERROR",
        message: "知识问答出现未知错误",
      },
      { status: 500 },
    );
  }
}
