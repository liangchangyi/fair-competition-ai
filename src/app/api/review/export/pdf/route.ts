import { NextResponse } from "next/server";
import {
  buildReviewPdfBuffer,
  REVIEW_PDF_FONT_MISSING_MESSAGE,
} from "@/lib/review/build-review-pdf";
import {
  buildReviewExportFilename,
  loadExportableReviewReport,
  ReviewExportError,
  type ReviewExportErrorCode,
} from "@/lib/review/load-exportable-review";
import { logReviewExport } from "@/lib/review/review-export-log";
import { REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE } from "@/lib/review/review-export-query-names";
import { buildAttachmentContentDisposition } from "@/lib/files/content-disposition";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

type ExportErrorBody = {
  ok: false;
  code: ReviewExportErrorCode;
  message: string;
};

type ExportRequestBody = {
  taskId?: unknown;
};

function failure(
  code: ReviewExportErrorCode,
  message: string,
  status: number,
): NextResponse<ExportErrorBody> {
  const logStatus =
    status === 403 || status === 404
      ? "forbidden"
      : status === 503
        ? "failed"
        : "failed";
  logReviewExport({
    format: "pdf",
    status: logStatus,
    hasRiskMeta: false,
    hasGenerationMeta: false,
    humanReviewEventCount: 0,
  });
  return NextResponse.json({ ok: false, code, message }, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

export async function POST(request: Request): Promise<Response> {
  try {
    let body: ExportRequestBody;
    try {
      body = (await request.json()) as ExportRequestBody;
    } catch {
      return failure("REVIEW_EXPORT_INVALID", "请求参数无效", 400);
    }

    const taskId = typeof body.taskId === "string" ? body.taskId.trim() : "";
    if (!taskId) {
      return failure(
        "REVIEW_EXPORT_INVALID",
        "请指定要导出的审查任务",
        400,
      );
    }

    const report = await loadExportableReviewReport(taskId);
    const buffer = await buildReviewPdfBuffer(report);
    const filename = buildReviewExportFilename(report.policyName, "pdf");

    logReviewExport({
      format: "pdf",
      status: "success",
      hasRiskMeta: report.answer.riskAssessmentMeta != null,
      hasGenerationMeta: report.answer.reviewGenerationMeta != null,
      humanReviewEventCount: report.humanReviewEvents.length,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(buffer.byteLength),
        "Content-Disposition": buildAttachmentContentDisposition(filename),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: unknown) {
    if (error instanceof ReviewExportError) {
      return failure(error.code, error.message, error.status);
    }
    if (
      error instanceof Error &&
      error.message === "REVIEW_PDF_FONT_MISSING"
    ) {
      return failure(
        "REVIEW_EXPORT_DATA_UNAVAILABLE",
        REVIEW_PDF_FONT_MISSING_MESSAGE,
        503,
      );
    }
    return failure(
      "REVIEW_EXPORT_DATA_UNAVAILABLE",
      REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
      503,
    );
  }
}
