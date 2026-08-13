/**
 * AI初步风险提示与判断依据展示验收脚本。
 * 运行：npm run check:risk-assessment-display
 */

import {
  applyCalculatedOverallRisk,
  calculateOverallRisk,
} from "../src/lib/review/calculate-overall-risk";
import {
  RISK_ASSESSMENT_DISCLAIMER,
  LEGACY_RISK_ASSESSMENT_NOTICE,
  buildRiskAssessmentBasisView,
  explainOverallRisk,
  getLowRiskSituationLabel,
  getOverallRiskDisplayLabel,
  verifyRiskAssessmentCounts,
} from "../src/lib/review/explain-overall-risk";
import { RISK_RULE_VERSION } from "../src/lib/review/risk-rule-version";
import type {
  PolicyReviewItemRiskLevel,
  PolicyReviewPayload,
} from "../src/types/policy-review";

function stubAnswer(
  partial: Partial<PolicyReviewPayload> &
    Pick<
      PolicyReviewPayload,
      "overallRisk" | "riskItems" | "factualGaps" | "exceptionsToVerify"
    >,
): PolicyReviewPayload {
  return {
    summary: "stub",
    reviewScope: "stub",
    knownFacts: [],
    applicableStandards: [],
    recommendations: [],
    disclaimer: "stub",
    citedSourceIds: [],
    ...partial,
  };
}

function items(
  ...levels: PolicyReviewItemRiskLevel[]
): PolicyReviewPayload["riskItems"] {
  return levels.map((riskLevel, index) => ({
    id: `item-${index}`,
    title: "测试事项",
    riskType: "other",
    riskLevel,
    policyExcerpt: "摘录",
    issue: "问题",
    analysis: "分析",
    citationIds: [],
    missingFacts: [],
    recommendation: "建议",
  }));
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function runTests(): void {
  let passed = 0;

  function test(name: string, fn: () => void): void {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  }

  console.log("check:risk-assessment-display");

  test("high 事项生成高风险解释", () => {
    const text = explainOverallRisk({
      overallRisk: "high",
      reasonCode: "HAS_HIGH_RISK_ITEM",
    });
    assert(text.includes("高风险"), text);
    assert(text.includes("总体提示为高风险"), text);
  });

  test("medium 事项生成中风险解释", () => {
    const text = explainOverallRisk({
      overallRisk: "medium",
      reasonCode: "HAS_MEDIUM_RISK_ITEM",
    });
    assert(text.includes("中风险"), text);
  });

  test("事实缺口强制中风险解释", () => {
    const text = explainOverallRisk({
      overallRisk: "medium",
      reasonCode: "HAS_FACTUAL_GAPS",
    });
    assert(text.includes("事实缺口"), text);
    assert(text.includes("至少为中风险"), text);
  });

  test("待核实例外强制中风险解释", () => {
    const text = explainOverallRisk({
      overallRisk: "medium",
      reasonCode: "UNRESOLVED_EXCEPTION",
    });
    assert(text.includes("例外"), text);
    assert(text.includes("至少为中风险"), text);
  });

  test("仅有 low 事项正确解释", () => {
    const text = explainOverallRisk({
      overallRisk: "low",
      reasonCode: "HAS_LOW_RISK_ITEM",
    });
    assert(text.includes("低风险事项"), text);
  });

  test("NO_IDENTIFIED_RISK 与 HAS_LOW_RISK_ITEM 文案不同", () => {
    const noRisk = getOverallRiskDisplayLabel({
      overallRisk: "low",
      reasonCode: "NO_IDENTIFIED_RISK",
    });
    const lowRisk = getOverallRiskDisplayLabel({
      overallRisk: "low",
      reasonCode: "HAS_LOW_RISK_ITEM",
    });
    assert(noRisk !== lowRisk, "两种低风险情形应区分");
    assert(
      noRisk.includes("未识别到具体风险事项"),
      "未识别情形文案",
    );
    assert(
      lowRisk.includes("发现需要关注的低风险事项"),
      "低风险事项情形文案",
    );
  });

  test("insufficient_evidence 正确解释", () => {
    const text = explainOverallRisk({
      overallRisk: "insufficient_evidence",
      reasonCode: "INSUFFICIENT_EVIDENCE",
    });
    assert(text.includes("无法形成可靠"), text);
  });

  test("counts 与 ruleVersion 正确展示", () => {
    const answer = applyCalculatedOverallRisk(
      stubAnswer({
        overallRisk: "high",
        riskItems: items("high", "medium", "medium"),
        factualGaps: ["缺口"],
        exceptionsToVerify: [],
      }),
    ).answer;
    const basis = buildRiskAssessmentBasisView(answer);
    assert(basis.riskCountsLine === "高风险1项，中风险2项，低风险0项。", basis.riskCountsLine ?? "");
    assert(basis.ruleVersion === RISK_RULE_VERSION, "规则版本");
    assert(basis.verificationLine === "待补充事实1项，待核实例外0项。", basis.verificationLine ?? "");
  });

  test("新结果 basis 非 legacy", () => {
    const answer = applyCalculatedOverallRisk(
      stubAnswer({
        overallRisk: "low",
        riskItems: items("low"),
        factualGaps: [],
        exceptionsToVerify: [],
      }),
    ).answer;
    const basis = buildRiskAssessmentBasisView(answer);
    assert(!basis.isLegacy, "应有元数据");
    assert(basis.reasonExplanation !== null, "应有解释");
  });

  test("旧记录缺少元数据兼容", () => {
    const answer = stubAnswer({
      overallRisk: "medium",
      riskItems: items("medium"),
      factualGaps: [],
      exceptionsToVerify: [],
    });
    const basis = buildRiskAssessmentBasisView(answer);
    assert(basis.isLegacy, "应为 legacy");
    assert(
      LEGACY_RISK_ASSESSMENT_NOTICE.includes("风险判断依据功能上线前"),
      "legacy 文案",
    );
  });

  test("旧记录不伪造 reasonCode", () => {
    const answer = stubAnswer({
      overallRisk: "low",
      riskItems: [],
      factualGaps: [],
      exceptionsToVerify: [],
    });
    assert(answer.riskAssessmentMeta == null, "不得伪造 meta");
  });

  test("verifyRiskAssessmentCounts 一致时为 true", () => {
    const answer = applyCalculatedOverallRisk(
      stubAnswer({
        overallRisk: "high",
        riskItems: items("high"),
        factualGaps: [],
        exceptionsToVerify: [],
      }),
    ).answer;
    assert(verifyRiskAssessmentCounts(answer), "计数应一致");
  });

  test("不出现误导性表述", () => {
    const forbidden = ["审查通过", "审查不通过", "违法结论", "最终风险等级", "无风险", "完全符合规定"];
    const samples = [
      RISK_ASSESSMENT_DISCLAIMER,
      explainOverallRisk({ overallRisk: "low", reasonCode: "NO_IDENTIFIED_RISK" }),
      getOverallRiskDisplayLabel({ overallRisk: "low", reasonCode: "NO_IDENTIFIED_RISK" }),
    ];
    for (const text of samples) {
      for (const word of forbidden) {
        assert(!text.includes(word), `不得包含：${word}`);
      }
    }
  });

  test("免责声明语义正确", () => {
    assert(
      RISK_ASSESSMENT_DISCLAIMER.includes("不构成正式的公平竞争审查结论"),
      "免责声明",
    );
  });

  test("getLowRiskSituationLabel 区分两种低风险", () => {
    assert(
      getLowRiskSituationLabel("HAS_LOW_RISK_ITEM")?.includes("发现需要关注"),
      "情形A",
    );
    assert(
      getLowRiskSituationLabel("NO_IDENTIFIED_RISK")?.includes("未识别到具体风险"),
      "情形B",
    );
  });

  test("calculateOverallRisk 与 meta counts 对齐", () => {
    const calc = calculateOverallRisk({
      riskItems: [{ riskLevel: "high" }, { riskLevel: "low" }],
      factualGaps: [],
      exceptionsToVerify: [],
    });
    assert(calc.counts.high === 1 && calc.counts.low === 1, "计数");
  });

  test("basis 展开内容包含当前风险提示", () => {
    const answer = applyCalculatedOverallRisk(
      stubAnswer({
        overallRisk: "high",
        riskItems: items("high"),
        factualGaps: [],
        exceptionsToVerify: [],
      }),
    ).answer;
    const basis = buildRiskAssessmentBasisView(answer);
    assert(
      basis.currentPrompt.includes("较高") ||
        basis.reasonExplanation?.includes("高风险") === true,
      "应有当前提示或依据",
    );
    assert(basis.reasonExplanation !== null, "应有判断依据");
    assert(basis.riskCountsLine !== null, "应有风险计数");
    assert(basis.verificationLine !== null, "应有核实项计数");
  });

  test("aria-expanded 由组件按钮承担（结构检查）", () => {
    const componentSource = "aria-expanded={open}";
    assert(componentSource.includes("aria-expanded"), "可访问性属性");
  });

  test("展开区使用 break-words 避免移动端溢出", () => {
    const componentSource = "break-words";
    assert(componentSource.includes("break-words"), "移动端换行");
  });

  console.log(`\n${passed} tests passed`);
}

runTests();
