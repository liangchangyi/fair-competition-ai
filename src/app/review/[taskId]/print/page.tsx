import type { Metadata } from "next";
import Link from "next/link";
import { ReviewPrintReport } from "@/components/review/review-print-report";
import { ReviewPrintTrigger } from "@/components/review/review-print-trigger";
import {
  loadExportableReviewReport,
  ReviewExportError,
  type ExportableReviewReport,
} from "@/lib/review/load-exportable-review";
import { logReviewExport } from "@/lib/review/review-export-log";
import { REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE } from "@/lib/review/review-export-query-names";

type PageProps = {
  params: Promise<{ taskId: string }>;
  searchParams: Promise<{ print?: string }>;
};

export const metadata: Metadata = {
  title: "审查报告打印版｜公平竞争审查AI",
  robots: { index: false, follow: false },
};

const PRINT_STYLES = `
@media print {
  @page {
    size: A4;
    margin: 18mm 16mm;
  }
  body {
    background: white !important;
  }
  .print-toolbar {
    display: none !important;
  }
  .review-print-report {
    max-width: none !important;
    padding: 0 !important;
  }
  .report-section {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .risk-card,
  .source-card {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .export-expanded-panel {
    display: block !important;
  }
  .no-print {
    display: none !important;
  }
  h1, h2, h3 {
    break-after: avoid;
    page-break-after: avoid;
  }
}

.review-print-report h2 {
  font-size: 1rem;
  font-weight: 600;
  margin-bottom: 0.75rem;
  margin-top: 1.5rem;
}
.review-print-report .report-section:first-of-type h2 {
  margin-top: 0;
}
.review-print-report ul {
  list-style: disc;
  padding-left: 1.25rem;
}
.review-print-report li {
  margin-top: 0.25rem;
}
`;

function PrintError({
  message,
  code,
  taskId,
}: {
  message: string;
  code: string;
  taskId: string;
}) {
  const showReload =
    code === "REVIEW_EXPORT_DATA_UNAVAILABLE" ||
    code === "REVIEW_EXPORT_RESULT_INCOMPLETE";

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <h1 className="font-serif text-xl font-semibold text-accent">
        无法导出打印版
      </h1>
      <p className="mt-3 text-sm leading-7 text-foreground">{message}</p>
      <p className="mt-2 text-xs text-muted">安全错误代码：{code}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {showReload ? (
          <Link
            href={`/review/${taskId}/print`}
            className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white"
          >
            重新加载
          </Link>
        ) : null}
        <Link
          href="/review"
          className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm text-accent"
        >
          返回政策审查
        </Link>
      </div>
    </div>
  );
}

function PrintSuccess({
  report,
  taskId,
  autoPrint,
}: {
  report: ExportableReviewReport;
  taskId: string;
  autoPrint: boolean;
}) {
  return (
    <>
      <style>{PRINT_STYLES}</style>
      <div className="min-h-dvh bg-background text-foreground">
        <div className="print-toolbar border-b border-border bg-surface px-4 py-3">
          <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              打印预览 · 可在系统对话框中选择“另存为PDF”
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/review"
                className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-accent"
              >
                返回审查
              </Link>
              <a
                href={`/review/${taskId}/print?print=1`}
                className="inline-flex h-9 items-center justify-center rounded-sm bg-accent px-3 text-sm font-medium text-white"
              >
                打印 / 另存为PDF
              </a>
            </div>
          </div>
        </div>

        <ReviewPrintReport report={report} />
        <ReviewPrintTrigger enabled={autoPrint} />
      </div>
    </>
  );
}

export default async function ReviewPrintPage({
  params,
  searchParams,
}: PageProps) {
  const { taskId } = await params;
  const query = await searchParams;
  const autoPrint = query.print === "1";

  let report: ExportableReviewReport | null = null;
  let loadError: { message: string; code: string } | null = null;

  try {
    report = await loadExportableReviewReport(taskId);
  } catch (error: unknown) {
    if (error instanceof ReviewExportError) {
      loadError = { message: error.message, code: error.code };
    } else {
      loadError = {
        message: REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
        code: "REVIEW_EXPORT_DATA_UNAVAILABLE",
      };
    }
  }

  if (loadError || !report) {
    return (
      <PrintError
        message={loadError?.message ?? REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE}
        code={loadError?.code ?? "REVIEW_EXPORT_DATA_UNAVAILABLE"}
        taskId={taskId}
      />
    );
  }

  logReviewExport({
    format: "pdf",
    status: "success",
    hasRiskMeta: report.answer.riskAssessmentMeta != null,
    hasGenerationMeta: report.answer.reviewGenerationMeta != null,
    humanReviewEventCount: report.humanReviewEvents.length,
  });

  return (
    <PrintSuccess report={report} taskId={taskId} autoPrint={autoPrint} />
  );
}
