import { NextResponse } from "next/server";
import {
  HumanReviewServiceError,
  requireAuthForHumanReview,
  updateReviewHumanStatus,
} from "@/lib/review/update-human-review";
import { listHumanReviewEventsForTask } from "@/lib/review/query-human-review-events";
import {
  isHumanReviewStatus,
  type HumanReviewErrorCode,
  type HumanReviewUpdateResponse,
} from "@/types/human-review";
import { normalizeHumanReviewComment } from "@/lib/review/normalize-human-review-comment";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

type RequestBody = {
  status?: unknown;
  note?: unknown;
  expectedPreviousStatus?: unknown;
};

function logHumanReviewApiFailure(code: HumanReviewErrorCode, status: number): void {
  console.warn(
    `operation=human-review-api status=failed code=${code} httpStatus=${status}`,
  );
}

function failure(
  code: HumanReviewErrorCode,
  message: string,
  status: number,
): NextResponse<HumanReviewUpdateResponse> {
  logHumanReviewApiFailure(code, status);
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<NextResponse<HumanReviewUpdateResponse>> {
  try {
    const { taskId } = await context.params;
    if (
      !taskId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        taskId,
      )
    ) {
      return failure(
        "HUMAN_REVIEW_NOT_FOUND",
        "审查结果不存在或无权访问",
        404,
      );
    }

    const { supabase } = await requireAuthForHumanReview();

    let body: RequestBody;
    try {
      body = (await request.json()) as RequestBody;
    } catch {
      return failure(
        "HUMAN_REVIEW_INVALID_STATUS",
        "请求格式无效",
        400,
      );
    }

    if (!isHumanReviewStatus(body.status)) {
      return failure(
        "HUMAN_REVIEW_INVALID_STATUS",
        "人工复核状态无效",
        400,
      );
    }

    if (!isHumanReviewStatus(body.expectedPreviousStatus)) {
      return failure(
        "HUMAN_REVIEW_INVALID_STATUS",
        "人工复核状态无效",
        400,
      );
    }

    const note = normalizeHumanReviewComment(body.note);

    const humanReview = await updateReviewHumanStatus({
      supabase,
      taskId,
      status: body.status,
      note,
      expectedPreviousStatus: body.expectedPreviousStatus,
    });

    const events = await listHumanReviewEventsForTask({ supabase, taskId });

    return NextResponse.json(
      { ok: true, humanReview, events },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof HumanReviewServiceError) {
      return failure(error.code, error.message, error.status);
    }
    return failure(
      "HUMAN_REVIEW_UNKNOWN_ERROR",
      "人工复核保存失败，请稍后重试",
      500,
    );
  }
}
