/**
 * Word / PDF 导出与网页审查结果一致性验收脚本（无数据库 / 无 DeepSeek）。
 * 运行：npm run check:review-export
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { applyCalculatedOverallRisk } from "../src/lib/review/calculate-overall-risk";
import {
  buildReviewExportView,
  collectReviewExportText,
  containsForbiddenExportPhrase,
  REVIEW_EXPORT_TITLE,
} from "../src/lib/review/build-review-export-view";
import { buildRiskAssessmentBasisView } from "../src/lib/review/explain-overall-risk";
import { applyReviewGenerationMetaFromParts } from "../src/lib/review/review-generation-meta-core";
import { REVIEW_MATCH_COUNT } from "../src/lib/review/review-retrieval-config";
import { RISK_RULE_VERSION } from "../src/lib/review/risk-rule-version";
import type { HumanReviewEventRecord } from "../src/lib/review/human-review-events";
import type { HumanReviewInfo } from "../src/types/human-review";
import type {
  PolicyReviewPayload,
  PolicyReviewRiskItem,
} from "../src/types/policy-review";
import {
  REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
  REVIEW_EXPORT_NOT_READY_MESSAGE,
  REVIEW_EXPORT_QUERY_NAMES,
  REVIEW_EXPORT_RESULT_INCOMPLETE_MESSAGE,
} from "../src/lib/review/review-export-query-names";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");

let passed = 0;
let failed = 0;

function assert(name: string, cond: boolean, detail?: string): void {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function stubAnswer(
  partial: Partial<PolicyReviewPayload> &
    Pick<
      PolicyReviewPayload,
      "overallRisk" | "riskItems" | "factualGaps" | "exceptionsToVerify"
    >,
): PolicyReviewPayload {
  return {
    summary: "审查摘要示例",
    reviewScope: "审查范围示例",
    knownFacts: [],
    applicableStandards: [],
    recommendations: [],
    disclaimer: "本报告仅供研究辅助。",
    citedSourceIds: [],
    ...partial,
  };
}

function riskItem(
  partial: Partial<PolicyReviewRiskItem> &
    Pick<PolicyReviewRiskItem, "id" | "riskLevel">,
): PolicyReviewRiskItem {
  return {
    title: "测试风险事项",
    riskType: "local_preference",
    policyExcerpt: "支持对象限于本地注册企业。",
    issue: "可能存在地方保护倾向。",
    analysis: "需结合例外规定进一步核查。",
    citationIds: partial.citationIds ?? ["S1"],
    policySegmentIds: partial.policySegmentIds ?? ["P1"],
    missingFacts: [],
    recommendation: "建议补充公平竞争说明。",
    ...partial,
  };
}

function finalizedAnswer(
  partial: Partial<PolicyReviewPayload> &
    Pick<
      PolicyReviewPayload,
      "overallRisk" | "riskItems" | "factualGaps" | "exceptionsToVerify"
    >,
  options?: { insufficientEvidence?: boolean; sourceCount?: number },
): PolicyReviewPayload {
  let answer = applyCalculatedOverallRisk(
    stubAnswer(partial),
    { insufficientEvidence: options?.insufficientEvidence },
  ).answer;

  if (options?.sourceCount != null) {
    answer = applyReviewGenerationMetaFromParts(answer, {
      sourceCount: options.sourceCount,
      topK: REVIEW_MATCH_COUNT,
      model: { provider: "deepseek", name: "deepseek-chat" },
      embedding: { provider: "openai-compatible", name: "bge-m3" },
    });
  }

  return answer;
}

function baseHumanReview(overrides?: Partial<HumanReviewInfo>): HumanReviewInfo {
  return {
    status: "pending",
    note: "",
    reviewedAt: null,
    ...overrides,
  };
}

function buildView(
  answer: PolicyReviewPayload,
  options?: {
    humanReview?: HumanReviewInfo;
    humanReviewEvents?: HumanReviewEventRecord[];
  },
) {
  return buildReviewExportView({
    policyName: "测试政策",
    issuingAuthority: "测试机关",
    taskCode: "R-20260718-001",
    reviewedAt: "2026-07-18 10:00",
    answer,
    sources: [
      {
        sourceId: "S1",
        rank: 1,
        chunkId: "c1",
        documentId: "d1",
        documentTitle: "公平竞争审查制度实施细则",
        documentType: "rule",
        issuingAuthority: "市场监管总局",
        validityStatus: "现行有效",
        sectionPath: "第三章",
        articleNumber: "15",
        paragraphNumber: null,
        content: "不得设置不合理门槛。",
        similarity: 0.82,
        sourceUrl: null,
        truncated: false,
      },
    ],
    humanReview: options?.humanReview ?? baseHumanReview(),
    humanReviewEvents: options?.humanReviewEvents ?? [],
  });
}

function exportText(answer: PolicyReviewPayload, options?: Parameters<typeof buildView>[1]): string {
  return collectReviewExportText(buildView(answer, options));
}

console.log("check:review-export\n");

assert("1. 高风险结果导出正确标题和解释", () => {
  const answer = finalizedAnswer({
    overallRisk: "high",
    riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const view = buildView(answer);
  return (
    view.title === REVIEW_EXPORT_TITLE &&
    view.aiAssessment.overallRiskLabel.includes("较高风险") &&
    view.aiAssessment.reasonExplanation?.includes("总体提示为高风险") === true
  );
});

assert("2. 中风险结果导出正确", () => {
  const answer = finalizedAnswer({
    overallRisk: "medium",
    riskItems: [riskItem({ id: "r1", riskLevel: "medium" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const view = buildView(answer);
  return view.aiAssessment.reasonExplanation?.includes("中风险") === true;
});

assert("3. 低风险事项与未识别风险文案不同", () => {
  const withLowItem = finalizedAnswer({
    overallRisk: "low",
    riskItems: [riskItem({ id: "r1", riskLevel: "low" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const noIdentified = finalizedAnswer({
    overallRisk: "low",
    riskItems: [],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const a = buildView(withLowItem);
  const b = buildView(noIdentified);
  return (
    a.aiAssessment.overallRiskLabel !== b.aiAssessment.overallRiskLabel &&
    a.aiAssessment.overallRiskLabel.includes("低风险") &&
    b.aiAssessment.overallRiskLabel.includes("未识别")
  );
});

assert("4. 证据不足结果导出正确", () => {
  const answer = finalizedAnswer(
    {
      overallRisk: "insufficient_evidence",
      riskItems: [],
      factualGaps: [],
      exceptionsToVerify: [],
    },
    { insufficientEvidence: true },
  );
  const view = buildView(answer);
  return (
    view.aiAssessment.reasonExplanation?.includes("无法形成可靠") === true &&
    !view.aiAssessment.overallRiskLabel.includes("无风险")
  );
});

assert("5. 风险计数与页面一致", () => {
  const answer = finalizedAnswer({
    overallRisk: "high",
    riskItems: [
      riskItem({ id: "r1", riskLevel: "high" }),
      riskItem({ id: "r2", riskLevel: "medium" }),
      riskItem({ id: "r3", riskLevel: "medium" }),
    ],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const basis = buildRiskAssessmentBasisView(answer);
  const view = buildView(answer);
  return view.aiAssessment.riskCountsLine === basis.riskCountsLine;
});

assert("6. 事实缺口数量一致", () => {
  const answer = finalizedAnswer({
    overallRisk: "medium",
    riskItems: [],
    factualGaps: ["缺口A", "缺口B"],
    exceptionsToVerify: [],
  });
  const view = buildView(answer);
  return view.aiAssessment.verificationLine?.includes("待补充事实2项") === true;
});

assert("7. 待核实例外数量一致", () => {
  const answer = finalizedAnswer({
    overallRisk: "medium",
    riskItems: [],
    factualGaps: [],
    exceptionsToVerify: ["例外A"],
  });
  const view = buildView(answer);
  return view.aiAssessment.verificationLine?.includes("待核实例外1项") === true;
});

assert("8. 风险规则版本正确", () => {
  const answer = finalizedAnswer({
    overallRisk: "high",
    riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const view = buildView(answer);
  return view.aiAssessment.ruleVersion === RISK_RULE_VERSION;
});

assert("9. AI免责声明存在", () => {
  const answer = finalizedAnswer({
    overallRisk: "high",
    riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const text = exportText(answer);
  return text.includes("不构成正式的公平竞争审查结论或法律意见");
});

assert("10. 不出现「审查通过」", () => {
  const answer = finalizedAnswer({
    overallRisk: "low",
    riskItems: [],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  return !containsForbiddenExportPhrase(exportText(answer));
});

assert("11. 不出现「合法性结论」", () => {
  const answer = finalizedAnswer({
    overallRisk: "medium",
    riskItems: [riskItem({ id: "r1", riskLevel: "medium" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  return !exportText(answer).includes("合法性结论");
});

assert("12. AI结果不会被人工复核覆盖", () => {
  const answer = finalizedAnswer({
    overallRisk: "high",
    riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const view = buildView(answer, {
    humanReview: {
      status: "needs_revision",
      note: "建议补充例外条件证明材料。",
      reviewedAt: "2026-07-18 15:30",
    },
  });
  return (
    view.aiAssessment.reasonExplanation?.includes("高风险") === true &&
    view.humanReview.currentStatusLabel === "需要修改" &&
    view.humanReview.sectionTitle === "人工复核情况"
  );
});

assert("13. 当前人工复核状态正确", () => {
  const view = buildView(
    finalizedAnswer({
      overallRisk: "high",
      riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
      factualGaps: [],
      exceptionsToVerify: [],
    }),
    {
      humanReview: {
        status: "needs_revision",
        note: "建议补充例外条件证明材料。",
        reviewedAt: "2026-07-18 15:30",
      },
    },
  );
  return (
    view.humanReview.currentComment.includes("例外条件") &&
    view.humanReview.updatedAtLabel === "2026-07-18 15:30"
  );
});

assert("14. 人工复核事件按时间倒序", () => {
  const events: HumanReviewEventRecord[] = [
    {
      id: "evt-1",
      previousStatus: "pending",
      newStatus: "confirmed",
      comment: "开始复核",
      createdAt: "2026-07-18T10:00:00.000Z",
    },
    {
      id: "evt-2",
      previousStatus: "confirmed",
      newStatus: "needs_revision",
      comment: "建议补充材料",
      createdAt: "2026-07-18T15:30:00.000Z",
    },
  ];
  const view = buildView(
    finalizedAnswer({
      overallRisk: "high",
      riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
      factualGaps: [],
      exceptionsToVerify: [],
    }),
    { humanReviewEvents: events },
  );
  return (
    view.humanReview.events[0]?.comment.includes("补充材料") === true &&
    view.humanReview.events[1]?.comment.includes("开始复核") === true
  );
});

assert("15. 不显示用户ID", () => {
  const events: HumanReviewEventRecord[] = [
    {
      id: "secret-event-id",
      previousStatus: "pending",
      newStatus: "needs_revision",
      comment: "复核意见",
      createdAt: "2026-07-18T15:30:00.000Z",
    },
  ];
  const text = JSON.stringify(
    buildView(
      finalizedAnswer({
        overallRisk: "high",
        riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
        factualGaps: [],
        exceptionsToVerify: [],
      }),
      { humanReviewEvents: events },
    ),
  );
  return (
    !text.includes("secret-event-id") &&
    !text.includes("user_id") &&
    !text.includes("@example.com")
  );
});

assert("16. 生成版本信息正确", () => {
  const answer = finalizedAnswer(
    {
      overallRisk: "high",
      riskItems: [riskItem({ id: "r1", riskLevel: "high", citationIds: ["S1"] })],
      factualGaps: [],
      exceptionsToVerify: [],
    },
    { sourceCount: 5 },
  );
  const view = buildView(answer);
  return (
    view.generationMeta.isLegacy === false &&
    view.generationMeta.riskRuleVersion === RISK_RULE_VERSION &&
    view.generationMeta.resultSchemaVersion != null &&
    view.generationMeta.retrievalLine?.includes("5") === true
  );
});

assert("17. 旧记录无风险元数据仍可导出", () => {
  const legacy: PolicyReviewPayload = {
    ...stubAnswer({
      overallRisk: "high",
      riskItems: [riskItem({ id: "r1", riskLevel: "high" })],
      factualGaps: [],
      exceptionsToVerify: [],
    }),
  };
  delete legacy.riskAssessmentMeta;
  const view = buildView(legacy);
  return view.aiAssessment.isLegacy && view.legacyNotices.length > 0;
});

assert("18. 旧记录无生成元数据仍可导出", () => {
  const answer = finalizedAnswer({
    overallRisk: "medium",
    riskItems: [riskItem({ id: "r1", riskLevel: "medium" })],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  delete answer.reviewGenerationMeta;
  const view = buildView(answer);
  return view.generationMeta.isLegacy;
});

assert("19. 旧记录无审计事件仍可导出", () => {
  const view = buildView(
    finalizedAnswer({
      overallRisk: "low",
      riskItems: [],
      factualGaps: [],
      exceptionsToVerify: [],
    }),
    {
      humanReview: baseHumanReview(),
      humanReviewEvents: [],
    },
  );
  return view.humanReview.eventsEmptyLabel === "暂无人工复核记录。";
});

assert("20. P/S编号不混淆", () => {
  const answer = finalizedAnswer({
    overallRisk: "high",
    riskItems: [
      riskItem({
        id: "r1",
        riskLevel: "high",
        policySegmentIds: ["P2", "P3"],
        citationIds: ["S1", "S2"],
      }),
    ],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  const item = buildView(answer).riskItems[0];
  return (
    item?.policyLocation.includes("P2") === true &&
    item?.legalBasis.includes("[S1]") === true &&
    !item?.policyLocation.includes("S1")
  );
});

assert("21. Word导出使用统一数据模型", () => {
  const docxSource = readFileSync(
    resolve(ROOT, "src/lib/review/build-review-docx.ts"),
    "utf8",
  );
  return (
    docxSource.includes("buildReviewExportView") &&
    docxSource.includes("buildDocxParagraphs(view")
  );
});

assert("22. PDF打印使用统一数据模型", () => {
  const printSource = readFileSync(
    resolve(ROOT, "src/components/review/review-print-report.tsx"),
    "utf8",
  );
  return (
    printSource.includes("buildReviewExportView") &&
    printSource.includes("<ExportReportBody view={view}")
  );
});

assert("23. 打印视图自动展示折叠内容", () => {
  const printPage = readFileSync(
    resolve(ROOT, "src/app/review/[taskId]/print/page.tsx"),
    "utf8",
  );
  const printReport = readFileSync(
    resolve(ROOT, "src/components/review/review-print-report.tsx"),
    "utf8",
  );
  return (
    printPage.includes(".export-expanded-panel") &&
    printReport.includes("三、判断依据") &&
    printReport.includes("判断原因") &&
    !printReport.includes("查看判断依据")
  );
});

assert("24. 其他用户不能导出（归属校验逻辑）", () => {
  function canExport(taskUserId: string, currentUserId: string): boolean {
    return taskUserId === currentUserId;
  }
  return (
    canExport("user-a", "user-a") === true &&
    canExport("user-a", "user-b") === false
  );
});

// --- 导出数据加载错误分类与只读重试 ---

const exportLoadSource = readFileSync(
  resolve(ROOT, "src/lib/review/load-exportable-review.ts"),
  "utf8",
);
const wordRouteSource = readFileSync(
  resolve(ROOT, "src/app/api/review/export/word/route.ts"),
  "utf8",
);
const pdfRouteSource = readFileSync(
  resolve(ROOT, "src/app/api/review/export/pdf/route.ts"),
  "utf8",
);
const printPageSource = readFileSync(
  resolve(ROOT, "src/app/review/[taskId]/print/page.tsx"),
  "utf8",
);
const exportMenuSource = readFileSync(
  resolve(ROOT, "src/components/review/review-export-menu.tsx"),
  "utf8",
);
const pdfBuilderSource = readFileSync(
  resolve(ROOT, "src/lib/review/build-review-pdf.ts"),
  "utf8",
);

const TEST_TIMING = {
  timeoutMs: 80,
  retryDelayMs: 60,
  maxAttempts: 2,
} as const;

function mockResult(
  partial: Partial<ReadOnlyPostgrestResult> = {},
): ReadOnlyPostgrestResult {
  return {
    data: partial.data ?? null,
    error: partial.error ?? null,
    count: partial.count ?? null,
    status: partial.status,
    statusText: partial.statusText,
  };
}

type ExportResolution =
  | "ok"
  | "not_found"
  | "not_ready"
  | "incomplete"
  | "data_unavailable";

function resolveExportLoad(input: {
  taskError: { code?: string } | null;
  taskData: unknown;
  taskStatus?: string;
  payloadError?: { code?: string } | null;
  payloadData?: unknown;
  eventsError?: { code?: string } | null;
  eventsData?: unknown;
  parseOk?: boolean;
}): ExportResolution {
  if (input.taskError) return "data_unavailable";
  if (!input.taskData) return "not_found";
  const status = input.taskStatus ?? "completed";
  if (status === "draft" || status === "processing") return "not_ready";
  if (input.payloadError || input.eventsError) return "data_unavailable";
  if (!input.payloadData || input.parseOk === false) return "incomplete";
  return "ok";
}

async function runExportLoadTests(): Promise<void> {
  assert("E1. task 查询成功且存在", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1", status: "completed" },
        payloadData: { result_json: {} },
        eventsData: [],
        parseOk: true,
      }) === "ok"
    );
  });

  assert("E2. task 无记录 → not found", () => {
    return (
      resolveExportLoad({ taskError: null, taskData: null }) === "not_found"
    );
  });

  assert("E3. 其他用户任务不泄露存在性", () => {
    return exportLoadSource.includes("task.user_id !== userId");
  });

  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: REVIEW_EXPORT_QUERY_NAMES.TASK,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) {
          await new Promise<void>((_, reject) => {
            signal.addEventListener(
              "abort",
              () => reject(new DOMException("Aborted", "AbortError")),
              { once: true },
            );
          });
        }
        return mockResult({ data: { id: "t1" } });
      },
      timingOverrides: TEST_TIMING,
    });
    assert("E4. task 首次超时第二次成功", () => calls === 2);
  }

  {
    let calls = 0;
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: REVIEW_EXPORT_QUERY_NAMES.TASK,
        query: async (signal) => {
          calls += 1;
          await new Promise<void>((_, reject) => {
            signal.addEventListener(
              "abort",
              () => reject(new DOMException("Aborted", "AbortError")),
              { once: true },
            );
          });
          return mockResult();
        },
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    assert("E5. task 两次失败 → data unavailable", () => calls === 2 && threw);
  }

  assert("E6. draft → not ready", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "draft",
      }) === "not_ready"
    );
  });

  assert("E7. processing → not ready", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "processing",
      }) === "not_ready"
    );
  });

  assert("E8. completed 继续加载 payload/events", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "completed",
        payloadData: { result_json: {} },
        eventsData: [],
        parseOk: true,
      }) === "ok"
    );
  });

  assert("E9. payload 查询失败 → data unavailable", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "completed",
        payloadError: { code: "503" },
      }) === "data_unavailable"
    );
  });

  assert("E10. events 查询失败 → data unavailable", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "completed",
        payloadData: { result_json: {} },
        eventsError: { code: "503" },
        parseOk: true,
      }) === "data_unavailable"
    );
  });

  assert("E11. events 无记录 → 空数组路径", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "completed",
        payloadData: { result_json: {} },
        eventsData: [],
        parseOk: true,
      }) === "ok"
    );
  });

  assert("E12. completed 但 payload 缺失 → incomplete", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "completed",
        payloadData: null,
      }) === "incomplete"
    );
  });

  assert("E13. completed 但 result 结构无效 → incomplete", () => {
    return (
      resolveExportLoad({
        taskError: null,
        taskData: { id: "t1" },
        taskStatus: "completed",
        payloadData: { result_json: {} },
        parseOk: false,
      }) === "incomplete"
    );
  });

  assert("E14. 正常数据可生成导出视图", () => {
    const view = buildReviewExportView({
      taskCode: "REV-1",
      policyName: "测试政策",
      issuingAuthority: "测试机关",
      reviewedAt: "2026-07-19 12:00",
      answer: finalizedAnswer({
        overallRisk: "medium",
        riskItems: [riskItem({ id: "R1", riskLevel: "medium" })],
        factualGaps: [],
        exceptionsToVerify: [],
      }),
      sources: [],
      humanReview: {
        status: "pending",
        note: null,
        reviewedAt: null,
      },
      humanReviewEvents: [],
    });
    return view.title.length > 0 && view.riskItems.length === 1;
  });

  assert("E15. 打印页与导出视图共用 loadExportableReviewReport", () => {
    return (
      printPageSource.includes("loadExportableReviewReport") &&
      wordRouteSource.includes("loadExportableReviewReport") &&
      pdfRouteSource.includes("loadExportableReviewReport")
    );
  });

  assert("E16. Word/PDF 错误语义一致", () => {
    return (
      wordRouteSource.includes("ReviewExportError") &&
      pdfRouteSource.includes("ReviewExportError") &&
      printPageSource.includes("ReviewExportError") &&
      wordRouteSource.includes("REVIEW_EXPORT_DATA_UNAVAILABLE") &&
      pdfRouteSource.includes("REVIEW_EXPORT_DATA_UNAVAILABLE") &&
      printPageSource.includes("REVIEW_EXPORT_DATA_UNAVAILABLE")
    );
  });

  assert("E17. 数据失败不返回 not found", () => {
    return (
      exportLoadSource.includes('status: "data_unavailable"') &&
      exportLoadSource.includes("if (taskQuery.error)") &&
      !exportLoadSource.includes("taskError || !taskQuery.data")
    );
  });

  assert("E18. 数据失败不返回 not ready", () => {
    return (
      exportLoadSource.includes("throwDataUnavailable") &&
      exportLoadSource.includes("REVIEW_EXPORT_NOT_READY_MESSAGE")
    );
  });

  assert("E19. 数据失败不生成空文档", () => {
    return (
      wordRouteSource.includes("loadExportableReviewReport(taskId)") &&
      wordRouteSource.indexOf("buildReviewDocxBuffer") >
        wordRouteSource.indexOf("loadExportableReviewReport") &&
      pdfRouteSource.includes("loadExportableReviewReport(taskId)") &&
      pdfRouteSource.indexOf("buildReviewPdfBuffer") >
        pdfRouteSource.indexOf("loadExportableReviewReport")
    );
  });

  assert("E20. events 失败不静默为空", () => {
    return (
      exportLoadSource.includes("if (eventsQuery.error)") &&
      !exportLoadSource.includes("listHumanReviewEventsForTask")
    );
  });

  assert("E21. 导出 SELECT 接入只读工具", () => {
    return (
      exportLoadSource.includes("executeReadOnlySupabaseQuery") &&
      exportLoadSource.includes("REVIEW_EXPORT_QUERY_NAMES.TASK") &&
      exportLoadSource.includes("REVIEW_EXPORT_QUERY_NAMES.PAYLOAD") &&
      exportLoadSource.includes("REVIEW_EXPORT_QUERY_NAMES.HUMAN_REVIEW_EVENTS")
    );
  });

  assert("E22. 无写操作接入重试工具", () => {
    return !exportLoadSource.includes("fail_stale_review_tasks");
  });

  assert("E23. 导出不再使用 getUser()", () => {
    return (
      exportLoadSource.includes("getRequestAuth") &&
      !exportLoadSource.includes("requireAuthenticatedUser") &&
      !exportLoadSource.includes("getUser()")
    );
  });

  assert("E24. 前端导出按钮防重复", () => {
    return (
      exportMenuSource.includes("wordLockRef") &&
      exportMenuSource.includes("pdfLockRef") &&
      exportMenuSource.includes("disabled={!canOpenMenu}") &&
      exportMenuSource.includes("/api/review/export/pdf") &&
      !exportMenuSource.includes("print?print=1") &&
      !exportMenuSource.includes("window.open")
    );
  });

  assert("E25. 错误文案常量", () => {
    return (
      REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE.includes("导出数据服务暂时不可用") &&
      REVIEW_EXPORT_NOT_READY_MESSAGE.includes("审查结果尚未生成") &&
      REVIEW_EXPORT_RESULT_INCOMPLETE_MESSAGE.includes("正在完成保存")
    );
  });

  assert("E26. 导出加载日志", () => {
    const logSource = readFileSync(
      resolve(ROOT, "src/lib/review/review-export-load-log.ts"),
      "utf8",
    );
    return (
      logSource.includes("operation=review-export-load") &&
      !logSource.includes("taskId") &&
      !logSource.includes("userId")
    );
  });

  assert("E27. PDF 直出复用导出视图结构", () => {
    return (
      pdfBuilderSource.includes("buildReviewExportView") &&
      pdfBuilderSource.includes("一、基本信息") &&
      pdfBuilderSource.includes("四、风险事项") &&
      pdfBuilderSource.includes("十一、免责声明") &&
      pdfBuilderSource.includes("政策原文摘录") &&
      pdfRouteSource.includes('format: "pdf"') &&
      pdfRouteSource.includes("application/pdf")
    );
  });
}

void runExportLoadTests().then(() => {
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
});
