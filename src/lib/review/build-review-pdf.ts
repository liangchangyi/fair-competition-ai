import "server-only";

import PDFDocument from "pdfkit";
import {
  buildReviewExportView,
  type ReviewExportView,
} from "@/lib/review/build-review-export-view";
import type { ExportableReviewReport } from "@/lib/review/load-exportable-review";
import { resolveReviewPdfFontPath } from "@/lib/review/resolve-review-pdf-font";
import { HUMAN_REVIEW_DISCLAIMER } from "@/types/human-review";

export const REVIEW_PDF_FONT_MISSING_MESSAGE =
  "PDF 导出所需中文字体不可用。请配置 REVIEW_PDF_FONT_PATH，或将 NotoSansSC-Regular.otf 放到 assets/fonts/。";

type PdfWriter = {
  title: (text: string) => void;
  heading: (text: string) => void;
  subheading: (text: string) => void;
  body: (text: string) => void;
  meta: (label: string, value: string) => void;
  bullet: (text: string) => void;
  blank: () => void;
};

function contentWidth(doc: PDFKit.PDFDocument): number {
  return doc.page.width - doc.page.margins.left - doc.page.margins.right;
}

function createWriter(doc: PDFKit.PDFDocument): PdfWriter {
  const width = () => contentWidth(doc);

  return {
    title(text: string) {
      doc.fontSize(16).text(text, { width: width(), align: "center" });
      doc.moveDown(0.8);
    },
    heading(text: string) {
      doc.moveDown(0.4);
      doc.fontSize(13).text(text, { width: width() });
      doc.moveDown(0.25);
    },
    subheading(text: string) {
      doc.moveDown(0.2);
      doc.fontSize(12).text(text, { width: width() });
      doc.moveDown(0.15);
    },
    body(text: string) {
      doc.fontSize(10.5).text(text, { width: width(), align: "left" });
      doc.moveDown(0.15);
    },
    meta(label: string, value: string) {
      doc.fontSize(10.5).text(`${label}：${value}`, { width: width() });
      doc.moveDown(0.1);
    },
    bullet(text: string) {
      doc.fontSize(10.5).text(`• ${text}`, {
        width: width(),
        indent: 12,
      });
      doc.moveDown(0.08);
    },
    blank() {
      doc.moveDown(0.2);
    },
  };
}

function writePdfContent(view: ReviewExportView, writer: PdfWriter): void {
  writer.title(view.title);

  writer.heading("一、基本信息");
  writer.meta("政策名称", view.policyName);
  writer.meta("发文机关", view.issuingAuthority);
  writer.meta("任务编号", view.taskCode);
  writer.meta("审查时间", view.reviewedAt);
  writer.body(`审查摘要：${view.summary}`);
  writer.body(`审查范围：${view.reviewScope}`);

  writer.heading("二、AI初步审查结果");
  writer.subheading(view.aiAssessment.sectionTitle);
  writer.meta("当前提示", view.aiAssessment.overallRiskLabel);
  writer.body(view.aiAssessment.disclaimer);

  writer.heading("三、判断依据");
  if (view.aiAssessment.isLegacy) {
    for (const notice of view.legacyNotices.filter((item) =>
      item.includes("风险判断依据"),
    )) {
      writer.body(notice);
    }
  } else {
    if (view.aiAssessment.reasonExplanation) {
      writer.meta("判断原因", view.aiAssessment.reasonExplanation);
    }
    if (view.aiAssessment.riskCountsLine) {
      writer.meta("风险事项", view.aiAssessment.riskCountsLine);
    }
    if (view.aiAssessment.verificationLine) {
      writer.meta("其他需要核实", view.aiAssessment.verificationLine);
    }
    if (view.aiAssessment.ruleVersion) {
      writer.meta("风险规则版本", view.aiAssessment.ruleVersion);
    }
  }

  writer.heading("四、风险事项");
  if (view.riskItems.length === 0) {
    writer.body("本次未识别出需单独列明的风险事项。");
  } else {
    view.riskItems.forEach((item, index) => {
      writer.subheading(`（${index + 1}）${item.title}`);
      writer.meta("风险级别", item.riskLevelLabel);
      writer.meta("公平竞争审查类别", item.riskTypeLabel);
      writer.meta("涉及政策位置", item.policyLocation);
      writer.body("政策原文摘录：");
      writer.body(item.policyExcerpt);
      writer.body(`初步问题说明：${item.issue}`);
      writer.body(`初步分析：${item.analysis}`);
      writer.meta("规范依据", item.legalBasis);
      if (item.missingFacts.length > 0) {
        writer.body("建议人工核查事项：");
        for (const fact of item.missingFacts) {
          writer.bullet(fact);
        }
      }
      writer.body(`修改建议：${item.recommendation}`);
      writer.blank();
    });
  }

  writer.heading("五、待补充事实");
  if (view.factualGaps.length === 0) {
    writer.body("无");
  } else {
    for (const gap of view.factualGaps) {
      writer.bullet(gap);
    }
  }

  writer.heading("六、待核实例外");
  if (view.exceptionsToVerify.length === 0) {
    writer.body("无");
  } else {
    for (const item of view.exceptionsToVerify) {
      writer.bullet(item);
    }
  }

  writer.heading("七、规范依据");
  if (view.applicableStandards.length === 0 && view.sources.length === 0) {
    writer.body("无");
  } else {
    if (view.applicableStandards.length > 0) {
      view.applicableStandards.forEach((standard, index) => {
        writer.body(
          `${index + 1}. ${standard.title}${
            standard.citationIds.length > 0
              ? `（引用：${standard.citationIds.map((id) => `[${id}]`).join("、")}）`
              : ""
          }`,
        );
        writer.body(standard.description);
      });
      writer.blank();
    }
    for (const source of view.sources) {
      writer.body(`[${source.sourceId}] ${source.title}`);
      if (source.location) {
        writer.body(`位置：${source.location}`);
      }
      writer.body(source.content);
      writer.blank();
    }
  }

  writer.heading("八、人工复核情况");
  writer.meta("当前复核状态", view.humanReview.currentStatusLabel);
  writer.meta("当前复核意见", view.humanReview.currentComment);
  writer.meta("最近更新时间", view.humanReview.updatedAtLabel);
  writer.body(HUMAN_REVIEW_DISCLAIMER);

  writer.heading("九、人工复核记录");
  if (view.humanReview.showLegacyEventsNotice) {
    writer.body("该记录的早期人工复核操作未保存完整历史。");
  }
  if (view.humanReview.events.length === 0) {
    writer.body(view.humanReview.eventsEmptyLabel);
  } else {
    for (const event of view.humanReview.events) {
      writer.body(event.timeLabel);
      writer.meta("状态", event.statusTransition);
      writer.meta("意见", event.comment);
      writer.blank();
    }
  }

  writer.heading("十、生成与规则版本");
  if (view.generationMeta.isLegacy) {
    writer.body("该记录生成于版本追踪功能上线前，暂无完整生成版本信息。");
  } else {
    writer.meta(
      "结果结构版本",
      view.generationMeta.resultSchemaVersion ?? "—",
    );
    writer.meta("提示词版本", view.generationMeta.promptVersion ?? "—");
    writer.meta("检索配置版本", view.generationMeta.retrievalVersion ?? "—");
    writer.meta("风险规则版本", view.generationMeta.riskRuleVersion ?? "—");
    writer.meta("审查模型", view.generationMeta.modelLabel ?? "—");
    writer.meta("向量模型", view.generationMeta.embeddingLabel ?? "—");
    writer.meta("检索来源", view.generationMeta.retrievalLine ?? "—");
    writer.meta("生成时间", view.generationMeta.generatedAtLabel ?? "—");
  }

  writer.heading("十一、免责声明");
  writer.body(view.disclaimer);
}

export async function buildReviewPdfBuffer(
  report: ExportableReviewReport,
): Promise<Buffer> {
  const fontPath = resolveReviewPdfFontPath();
  if (!fontPath) {
    throw new Error("REVIEW_PDF_FONT_MISSING");
  }

  const view = buildReviewExportView({
    policyName: report.policyName,
    issuingAuthority: report.issuingAuthority,
    taskCode: report.taskCode,
    reviewedAt: report.reviewedAt,
    answer: report.answer,
    sources: report.sources,
    humanReview: report.humanReview,
    humanReviewEvents: report.humanReviewEvents,
  });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 54,
      info: {
        Title: view.title,
        Author: "公平竞争审查AI",
        Subject: "初步分析报告",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    doc.on("end", () => {
      resolve(Buffer.concat(chunks));
    });
    doc.on("error", (error: Error) => {
      reject(error);
    });

    try {
      doc.font(fontPath);
      writePdfContent(view, createWriter(doc));
      doc.end();
    } catch (error: unknown) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}
