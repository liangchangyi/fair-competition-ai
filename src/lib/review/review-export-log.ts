export type ReviewExportLogFormat = "word" | "pdf";

export type ReviewExportLogInput = {
  format: ReviewExportLogFormat;
  status: "success" | "forbidden" | "failed";
  hasRiskMeta: boolean;
  hasGenerationMeta: boolean;
  humanReviewEventCount: number;
};

export function logReviewExport(input: ReviewExportLogInput): void {
  const message = [
    "operation=review-export",
    `format=${input.format}`,
    `status=${input.status}`,
    `hasRiskMeta=${input.hasRiskMeta}`,
    `hasGenerationMeta=${input.hasGenerationMeta}`,
    `humanReviewEventCount=${input.humanReviewEventCount}`,
  ].join(" ");

  if (input.status === "success") {
    if (process.env.NODE_ENV === "development") {
      console.debug(message);
    }
    return;
  }

  console.warn(message);
}
