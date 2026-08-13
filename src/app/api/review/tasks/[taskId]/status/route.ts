import { NextResponse } from "next/server";
import { getReviewTaskStatus } from "@/lib/review/get-review-task-status";
import type { ReviewTaskStatusResponse } from "@/types/review-task-status";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

export async function GET(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse<ReviewTaskStatusResponse>> {
  const { taskId } = await context.params;
  const result = await getReviewTaskStatus(taskId);

  if (result.kind === "unauthenticated") {
    return NextResponse.json(
      {
        ok: false,
        code: "REVIEW_TASK_STATUS_UNAUTHENTICATED",
        message: "当前没有有效登录会话，请重新登录。",
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (result.kind === "session_error") {
    return NextResponse.json(
      {
        ok: false,
        code: "REVIEW_TASK_STATUS_UNAUTHENTICATED",
        message: "登录会话校验失败，请刷新页面后重试。",
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (result.kind === "forbidden" || result.kind === "not_found") {
    return NextResponse.json(
      {
        ok: false,
        code: "REVIEW_TASK_STATUS_NOT_FOUND",
        message: "未找到该审查任务，或当前账号无权访问。",
      },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  if (result.kind === "data_unavailable") {
    return NextResponse.json(
      {
        ok: false,
        code: "REVIEW_STATUS_DATA_UNAVAILABLE",
        message: "任务状态服务暂时不可用，请稍后重试。",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(result.payload, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}
