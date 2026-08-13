import "server-only";

import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import {
  buildReviewExportView,
  type ReviewExportView,
} from "@/lib/review/build-review-export-view";
import type { ExportableReviewReport } from "@/lib/review/load-exportable-review";
import { HUMAN_REVIEW_DISCLAIMER } from "@/types/human-review";

/** 中文阅读友好的默认字体（不捆绑字体文件） */
const BODY_FONT = "Microsoft YaHei";
const TITLE_FONT = "SimSun";

function run(
  text: string,
  options?: {
    bold?: boolean;
    size?: number;
    font?: string;
  },
): TextRun {
  return new TextRun({
    text,
    bold: options?.bold,
    size: options?.size ?? 21,
    font: options?.font ?? BODY_FONT,
  });
}

function heading(text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel]): Paragraph {
  return new Paragraph({
    heading: level,
    spacing: { before: 280, after: 160 },
    children: [
      run(text, {
        bold: true,
        size: level === HeadingLevel.TITLE ? 32 : 24,
        font: TITLE_FONT,
      }),
    ],
  });
}

function body(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 120 },
    children: [run(text)],
  });
}

function blank(): Paragraph {
  return new Paragraph({ spacing: { after: 80 }, children: [] });
}

function bullet(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 80 },
    indent: { left: 360 },
    children: [run(`• ${text}`)],
  });
}

function metaLine(label: string, value: string): Paragraph {
  return new Paragraph({
    spacing: { after: 80 },
    children: [run(`${label}：`, { bold: true }), run(value)],
  });
}

function buildDocxParagraphs(view: ReviewExportView): Paragraph[] {
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [run(view.title, { bold: true, size: 36, font: TITLE_FONT })],
    }),
  );

  children.push(heading("一、基本信息", HeadingLevel.HEADING_1));
  children.push(metaLine("政策名称", view.policyName));
  children.push(metaLine("发文机关", view.issuingAuthority));
  children.push(metaLine("任务编号", view.taskCode));
  children.push(metaLine("审查时间", view.reviewedAt));
  children.push(body(`审查摘要：${view.summary}`));
  children.push(body(`审查范围：${view.reviewScope}`));

  children.push(heading("二、AI初步审查结果", HeadingLevel.HEADING_1));
  children.push(heading(view.aiAssessment.sectionTitle, HeadingLevel.HEADING_2));
  children.push(metaLine("当前提示", view.aiAssessment.overallRiskLabel));
  children.push(body(view.aiAssessment.disclaimer));

  children.push(heading("三、判断依据", HeadingLevel.HEADING_1));
  if (view.aiAssessment.isLegacy) {
    for (const notice of view.legacyNotices.filter((item) =>
      item.includes("风险判断依据"),
    )) {
      children.push(body(notice));
    }
  } else {
    if (view.aiAssessment.reasonExplanation) {
      children.push(metaLine("判断原因", view.aiAssessment.reasonExplanation));
    }
    if (view.aiAssessment.riskCountsLine) {
      children.push(metaLine("风险事项", view.aiAssessment.riskCountsLine));
    }
    if (view.aiAssessment.verificationLine) {
      children.push(metaLine("其他需要核实", view.aiAssessment.verificationLine));
    }
    if (view.aiAssessment.ruleVersion) {
      children.push(metaLine("风险规则版本", view.aiAssessment.ruleVersion));
    }
  }

  children.push(heading("四、风险事项", HeadingLevel.HEADING_1));
  if (view.riskItems.length === 0) {
    children.push(body("本次未识别出需单独列明的风险事项。"));
  } else {
    view.riskItems.forEach((item, index) => {
      children.push(heading(`（${index + 1}）${item.title}`, HeadingLevel.HEADING_2));
      children.push(metaLine("风险级别", item.riskLevelLabel));
      children.push(metaLine("公平竞争审查类别", item.riskTypeLabel));
      children.push(metaLine("涉及政策位置", item.policyLocation));
      children.push(body("政策原文摘录："));
      children.push(body(item.policyExcerpt));
      children.push(body(`初步问题说明：${item.issue}`));
      children.push(body(`初步分析：${item.analysis}`));
      children.push(metaLine("规范依据", item.legalBasis));
      if (item.missingFacts.length > 0) {
        children.push(body("建议人工核查事项："));
        for (const fact of item.missingFacts) {
          children.push(bullet(fact));
        }
      }
      children.push(body(`修改建议：${item.recommendation}`));
      children.push(blank());
    });
  }

  children.push(heading("五、待补充事实", HeadingLevel.HEADING_1));
  if (view.factualGaps.length === 0) {
    children.push(body("无"));
  } else {
    for (const gap of view.factualGaps) {
      children.push(bullet(gap));
    }
  }

  children.push(heading("六、待核实例外", HeadingLevel.HEADING_1));
  if (view.exceptionsToVerify.length === 0) {
    children.push(body("无"));
  } else {
    for (const item of view.exceptionsToVerify) {
      children.push(bullet(item));
    }
  }

  children.push(heading("七、规范依据", HeadingLevel.HEADING_1));
  if (view.applicableStandards.length === 0 && view.sources.length === 0) {
    children.push(body("无"));
  } else {
    if (view.applicableStandards.length > 0) {
      view.applicableStandards.forEach((standard, index) => {
        children.push(
          body(
            `${index + 1}. ${standard.title}${
              standard.citationIds.length > 0
                ? `（引用：${standard.citationIds.map((id) => `[${id}]`).join("、")}）`
                : ""
            }`,
          ),
        );
        children.push(body(standard.description));
      });
      children.push(blank());
    }
    for (const source of view.sources) {
      children.push(body(`[${source.sourceId}] ${source.title}`));
      if (source.location) {
        children.push(body(`位置：${source.location}`));
      }
      children.push(body(source.content));
      children.push(blank());
    }
  }

  children.push(heading("八、人工复核情况", HeadingLevel.HEADING_1));
  children.push(metaLine("当前复核状态", view.humanReview.currentStatusLabel));
  children.push(metaLine("当前复核意见", view.humanReview.currentComment));
  children.push(metaLine("最近更新时间", view.humanReview.updatedAtLabel));
  children.push(body(HUMAN_REVIEW_DISCLAIMER));

  children.push(heading("九、人工复核记录", HeadingLevel.HEADING_1));
  if (view.humanReview.showLegacyEventsNotice) {
    children.push(body("该记录的早期人工复核操作未保存完整历史。"));
  }
  if (view.humanReview.events.length === 0) {
    children.push(body(view.humanReview.eventsEmptyLabel));
  } else {
    for (const event of view.humanReview.events) {
      children.push(body(event.timeLabel));
      children.push(metaLine("状态", event.statusTransition));
      children.push(metaLine("意见", event.comment));
      children.push(blank());
    }
  }

  children.push(heading("十、生成与规则版本", HeadingLevel.HEADING_1));
  if (view.generationMeta.isLegacy) {
    children.push(body("该记录生成于版本追踪功能上线前，暂无完整生成版本信息。"));
  } else {
    children.push(metaLine("结果结构版本", view.generationMeta.resultSchemaVersion ?? "—"));
    children.push(metaLine("提示词版本", view.generationMeta.promptVersion ?? "—"));
    children.push(metaLine("检索配置版本", view.generationMeta.retrievalVersion ?? "—"));
    children.push(metaLine("风险规则版本", view.generationMeta.riskRuleVersion ?? "—"));
    children.push(metaLine("审查模型", view.generationMeta.modelLabel ?? "—"));
    children.push(metaLine("向量模型", view.generationMeta.embeddingLabel ?? "—"));
    children.push(metaLine("检索来源", view.generationMeta.retrievalLine ?? "—"));
    children.push(metaLine("生成时间", view.generationMeta.generatedAtLabel ?? "—"));
  }

  children.push(heading("十一、免责声明", HeadingLevel.HEADING_1));
  children.push(body(view.disclaimer));

  return children;
}

export async function buildReviewDocxBuffer(
  report: ExportableReviewReport,
): Promise<Buffer> {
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

  const document = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 720,
              bottom: 720,
              left: 720,
            },
          },
        },
        children: buildDocxParagraphs(view),
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(document));
}

export { buildReviewExportView };
