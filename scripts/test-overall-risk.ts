/**
 * 总体风险确定性聚合 — 轻量回归脚本（不引入测试框架）。
 * 运行：npx tsx scripts/test-overall-risk.ts
 */

import {
  applyCalculatedOverallRisk,
  calculateOverallRisk,
  type CalculateOverallRiskInput,
} from "../src/lib/review/calculate-overall-risk";
import {
  explainOverallRisk,
  getOverallRiskDisplayLabel,
} from "../src/lib/review/explain-overall-risk";
import { RISK_RULE_VERSION } from "../src/lib/review/risk-rule-version";
import type {
  PolicyReviewItemRiskLevel,
  PolicyReviewPayload,
} from "../src/types/policy-review";

function stubAnswer(
  partial: Pick<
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

let passed = 0;
let failed = 0;

function assert(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function items(
  ...levels: PolicyReviewItemRiskLevel[]
): CalculateOverallRiskInput["riskItems"] {
  return levels.map((riskLevel) => ({ riskLevel }));
}

function calc(
  partial: Partial<CalculateOverallRiskInput> & {
    riskItems?: CalculateOverallRiskInput["riskItems"];
  },
) {
  return calculateOverallRisk({
    riskItems: partial.riskItems ?? [],
    factualGaps: partial.factualGaps ?? [],
    exceptionsToVerify: partial.exceptionsToVerify ?? [],
    insufficientEvidence: partial.insufficientEvidence,
  });
}

// 1. 有1项high → high
{
  const r = calc({ riskItems: items("high") });
  assert(
    "1 high → high",
    r.overallRisk === "high" && r.reasonCode === "HAS_HIGH_RISK_ITEM",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 2. 有high、medium、low → high
{
  const r = calc({ riskItems: items("high", "medium", "low") });
  assert(
    "2 mixed with high → high",
    r.overallRisk === "high" && r.reasonCode === "HAS_HIGH_RISK_ITEM",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 3. 无high，有medium → medium
{
  const r = calc({ riskItems: items("medium", "low") });
  assert(
    "3 medium → medium",
    r.overallRisk === "medium" && r.reasonCode === "HAS_MEDIUM_RISK_ITEM",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 4. 只有low → low
{
  const r = calc({ riskItems: items("low") });
  assert(
    "4 only low → low",
    r.overallRisk === "low" && r.reasonCode === "HAS_LOW_RISK_ITEM",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 5. 只有low，但有exceptionsToVerify → medium
{
  const r = calc({
    riskItems: items("low"),
    exceptionsToVerify: ["例外尚未核实"],
  });
  assert(
    "5 low + exception → medium",
    r.overallRisk === "medium" && r.reasonCode === "UNRESOLVED_EXCEPTION",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 6. 只有low，但有factualGaps → medium
{
  const r = calc({
    riskItems: items("low"),
    factualGaps: ["需补充适用对象"],
  });
  assert(
    "6 low + factualGaps → medium",
    r.overallRisk === "medium" && r.reasonCode === "HAS_FACTUAL_GAPS",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 7. 无风险事项，有factualGaps → medium
{
  const r = calc({ factualGaps: ["缺少完整条文"] });
  assert(
    "7 no items + factualGaps → medium",
    r.overallRisk === "medium" && r.reasonCode === "HAS_FACTUAL_GAPS",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 8. 无风险事项，有exceptionsToVerify → medium
{
  const r = calc({ exceptionsToVerify: ["国家安全例外待核实"] });
  assert(
    "8 no items + exception → medium",
    r.overallRisk === "medium" && r.reasonCode === "UNRESOLVED_EXCEPTION",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 9. 无风险事项、无缺口、无例外 → low + NO_IDENTIFIED_RISK
{
  const r = calc({});
  assert(
    "9 empty → low NO_IDENTIFIED_RISK",
    r.overallRisk === "low" && r.reasonCode === "NO_IDENTIFIED_RISK",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 10. 检索无有效来源 → insufficient_evidence
{
  const r = calc({ insufficientEvidence: true, factualGaps: ["相关现行规范文本"] });
  assert(
    "10 insufficient evidence",
    r.overallRisk === "insufficient_evidence" &&
      r.reasonCode === "INSUFFICIENT_EVIDENCE",
    `${r.overallRisk}/${r.reasonCode}`,
  );
}

// 11. 模型返回low但存在high事项 → 最终high（服务器覆盖）
{
  const { answer, calculation, modelRisk } = applyCalculatedOverallRisk(
    stubAnswer({
      overallRisk: "low",
      riskItems: [
        {
          id: "R1",
          title: "t",
          riskType: "other",
          riskLevel: "high",
          policyExcerpt: "e",
          issue: "i",
          analysis: "a",
          citationIds: ["S1"],
          missingFacts: [],
          recommendation: "r",
        },
      ],
      factualGaps: [],
      exceptionsToVerify: [],
    }),
  );
  assert(
    "11 model low overridden by high item",
    modelRisk === "low" &&
      answer.overallRisk === "high" &&
      calculation.reasonCode === "HAS_HIGH_RISK_ITEM",
    `${modelRisk}->${answer.overallRisk}/${calculation.reasonCode}`,
  );
}

// 12. 模型返回high但只有low事项 → 最终low
{
  const { answer, calculation, modelRisk } = applyCalculatedOverallRisk(
    stubAnswer({
      overallRisk: "high",
      riskItems: [
        {
          id: "R1",
          title: "t",
          riskType: "other",
          riskLevel: "low",
          policyExcerpt: "e",
          issue: "i",
          analysis: "a",
          citationIds: ["S1"],
          missingFacts: [],
          recommendation: "r",
        },
      ],
      factualGaps: [],
      exceptionsToVerify: [],
    }),
  );
  assert(
    "12 model high overridden by only-low items",
    modelRisk === "high" &&
      answer.overallRisk === "low" &&
      calculation.reasonCode === "HAS_LOW_RISK_ITEM",
    `${modelRisk}->${answer.overallRisk}/${calculation.reasonCode}`,
  );
}

// 三种审查形态（服务器聚合结果，对应实际审查落库字段）
{
  const highCase = calc({ riskItems: items("high", "medium") });
  const mediumCase = calc({ riskItems: items("medium") });
  const noRiskCase = calc({});
  assert(
    "scenario A high-risk review → high",
    highCase.overallRisk === "high",
  );
  assert(
    "scenario B medium-only review → medium",
    mediumCase.overallRisk === "medium",
  );
  assert(
    "scenario C no risk / no gaps → low NO_IDENTIFIED_RISK",
    noRiskCase.overallRisk === "low" &&
      noRiskCase.reasonCode === "NO_IDENTIFIED_RISK",
  );
}

// 保存 riskAssessmentMeta；模型伪造 meta 被覆盖
{
  const forged = stubAnswer({
    overallRisk: "low",
    riskItems: [
      {
        id: "R1",
        title: "t",
        riskType: "other",
        riskLevel: "high",
        policyExcerpt: "e",
        issue: "i",
        analysis: "a",
        citationIds: ["S1"],
        missingFacts: [],
        recommendation: "r",
      },
    ],
    factualGaps: [],
    exceptionsToVerify: [],
  });
  forged.riskAssessmentMeta = {
    ruleVersion: "FORGED",
    reasonCode: "NO_IDENTIFIED_RISK",
    counts: { high: 0, medium: 0, low: 99 },
  };
  const { answer } = applyCalculatedOverallRisk(forged);
  assert(
    "meta ruleVersion FCR-RISK-1.0",
    answer.riskAssessmentMeta?.ruleVersion === RISK_RULE_VERSION,
  );
  assert(
    "model cannot forge meta",
    answer.riskAssessmentMeta?.reasonCode === "HAS_HIGH_RISK_ITEM" &&
      answer.riskAssessmentMeta.counts.high === 1,
  );
}

// 展示标签区分
{
  assert(
    "display HAS_LOW_RISK_ITEM → 发现需要关注的低风险事项",
    getOverallRiskDisplayLabel({
      overallRisk: "low",
      reasonCode: "HAS_LOW_RISK_ITEM",
    }) === "发现需要关注的低风险事项。",
  );
  assert(
    "display NO_IDENTIFIED_RISK → 未识别到具体风险",
    getOverallRiskDisplayLabel({
      overallRisk: "low",
      reasonCode: "NO_IDENTIFIED_RISK",
    }) === "当前文本中未识别到具体风险事项。",
  );
  assert(
    "explain HAS_FACTUAL_GAPS",
    explainOverallRisk({
      overallRisk: "medium",
      reasonCode: "HAS_FACTUAL_GAPS",
    }).includes("事实缺口"),
  );
  assert(
    "explain UNRESOLVED_EXCEPTION",
    explainOverallRisk({
      overallRisk: "medium",
      reasonCode: "UNRESOLVED_EXCEPTION",
    }).includes("例外"),
  );
  assert(
    "explain INSUFFICIENT_EVIDENCE",
    explainOverallRisk({
      overallRisk: "insufficient_evidence",
      reasonCode: "INSUFFICIENT_EVIDENCE",
    }).includes("无法形成可靠"),
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
