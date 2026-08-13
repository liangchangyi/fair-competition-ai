/**
 * 审查结果结构与逻辑一致性验收脚本（无数据库 / 无模型）。
 * 运行：npm run check:review-consistency
 */

import { applyCalculatedOverallRisk } from "../src/lib/review/calculate-overall-risk";
import {
  REVIEW_CONSISTENCY_VALIDATION_FAILED_CODE,
  simulateReviewSaveGate,
} from "../src/lib/review/review-consistency-gate";
import {
  buildSegmentMap,
  resolvePolicySegmentExcerpt,
  segmentPolicyText,
} from "../src/lib/review/segment-policy-text";
import { validateReviewConsistency } from "../src/lib/review/validate-review-consistency";
import type {
  PolicyReviewPayload,
  PolicyReviewRiskItem,
} from "../src/types/policy-review";

const SAMPLE_POLICY =
  "第一条　对符合条件的企业给予支持。\n\n第二条　支持对象限于本地注册企业。";

const segments = segmentPolicyText(SAMPLE_POLICY);
const segmentMap = buildSegmentMap(segments);
const validSegmentIds = new Set(segments.map((segment) => segment.segmentId));
const validSourceIds = new Set(["S1", "S2"]);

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

function baseAnswer(
  partial: Partial<PolicyReviewPayload> &
    Pick<PolicyReviewPayload, "overallRisk" | "riskItems">,
): PolicyReviewPayload {
  return {
    summary: "stub-summary",
    reviewScope: "stub-scope",
    knownFacts: [],
    applicableStandards: [],
    factualGaps: [],
    exceptionsToVerify: [],
    recommendations: [],
    disclaimer: "stub-disclaimer",
    citedSourceIds: [],
    ...partial,
  };
}

function makeItem(
  partial: Partial<PolicyReviewRiskItem> &
    Pick<PolicyReviewRiskItem, "id" | "riskLevel">,
): PolicyReviewRiskItem {
  const segmentIds = partial.policySegmentIds ?? ["P1"];
  let excerpt = partial.policyExcerpt;
  if (excerpt === undefined) {
    try {
      excerpt = resolvePolicySegmentExcerpt({
        segmentIds,
        segmentMap,
      }).excerpt;
    } catch {
      excerpt = "fallback";
    }
  }

  return {
    title: "stub-title",
    riskType: "other",
    issue: "stub-issue",
    analysis: "stub-analysis",
    citationIds: ["S1"],
    missingFacts: [],
    recommendation: "stub-rec",
    policySegmentIds: segmentIds,
    policyExcerpt: excerpt,
    ...partial,
  };
}

function finalize(
  draft: PolicyReviewPayload,
  options?: { insufficientEvidence?: boolean },
): PolicyReviewPayload {
  return applyCalculatedOverallRisk(draft, options).answer;
}

function check(
  answer: PolicyReviewPayload,
  options?: { insufficientEvidence?: boolean },
) {
  return validateReviewConsistency({
    answer,
    validSegmentIds,
    segmentMap,
    validSourceIds,
    insufficientEvidence: options?.insufficientEvidence,
  });
}

function assertSaveGate(
  name: string,
  result: ReturnType<typeof validateReviewConsistency>,
  expectComplete: boolean,
) {
  const gate = simulateReviewSaveGate(result);
  if (expectComplete) {
    assert(
      name,
      gate.completeCalled && gate.failCode === null,
      `completeCalled=${gate.completeCalled} failCode=${gate.failCode}`,
    );
    return;
  }
  assert(
    name,
    !gate.completeCalled &&
      gate.failCode === REVIEW_CONSISTENCY_VALIDATION_FAILED_CODE,
    `completeCalled=${gate.completeCalled} failCode=${gate.failCode}`,
  );
}

function hasCode(
  result: ReturnType<typeof validateReviewConsistency>,
  code: string,
): boolean {
  return result.errors.some((error) => error.code === code);
}

// 1. 正常高风险
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  const result = check(answer);
  assert("1 high risk passes", result.valid, JSON.stringify(result.errors));
}

// 2. 正常中风险
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "medium" })],
    }),
  );
  assert("2 medium risk passes", check(answer).valid);
}

// 3. 正常低风险
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "high",
      riskItems: [makeItem({ id: "R1", riskLevel: "low" })],
    }),
  );
  assert("3 low risk passes", check(answer).valid);
}

// 4. 正常未发现明显风险
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "high",
      riskItems: [],
    }),
  );
  assert(
    "4 no identified risk passes",
    check(answer).valid &&
      answer.riskAssessmentMeta?.reasonCode === "NO_IDENTIFIED_RISK",
  );
}

// 5. 有高风险但总体 medium → 拒绝
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  answer.overallRisk = "medium";
  const result = check(answer);
  assert(
    "5 high item / medium overall rejected",
    !result.valid && hasCode(result, "REVIEW_CONSISTENCY_OVERALL_RISK_MISMATCH"),
  );
}

// 6. 风险数量统计错误
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      counts: { high: 0, medium: 9, low: 0 },
    };
  }
  const result = check(answer);
  assert(
    "6 count mismatch rejected",
    !result.valid && hasCode(result, "REVIEW_CONSISTENCY_RISK_COUNT_MISMATCH"),
  );
}

// 7. reasonCode 错误
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      reasonCode: "HAS_LOW_RISK_ITEM",
    };
  }
  const result = check(answer);
  assert(
    "7 wrong reasonCode rejected",
    !result.valid && hasCode(result, "REVIEW_CONSISTENCY_REASON_CODE_MISMATCH"),
  );
}

// 8. P99 不存在
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [
        makeItem({
          id: "R1",
          riskLevel: "medium",
          policySegmentIds: ["P99"],
          policyExcerpt: "伪造摘录",
        }),
      ],
    }),
  );
  const result = check(answer);
  assert(
    "8 missing P99 rejected",
    !result.valid &&
      hasCode(result, "REVIEW_CONSISTENCY_POLICY_SEGMENT_INVALID"),
  );
}

// 9. S1 写入 policySegmentIds
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [
        makeItem({
          id: "R1",
          riskLevel: "medium",
          policySegmentIds: ["S1"],
          policyExcerpt: "伪造摘录",
        }),
      ],
    }),
  );
  const result = check(answer);
  assert(
    "9 S id in policySegmentIds rejected",
    !result.valid &&
      hasCode(result, "REVIEW_CONSISTENCY_POLICY_SEGMENT_INVALID"),
  );
}

// 10. S99 不存在
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [
        makeItem({
          id: "R1",
          riskLevel: "medium",
          citationIds: ["S99"],
        }),
      ],
    }),
  );
  const result = check(answer);
  assert(
    "10 missing S99 rejected",
    !result.valid && hasCode(result, "REVIEW_CONSISTENCY_CITATION_INVALID"),
  );
}

// 11. P1 写入 citationIds
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [
        makeItem({
          id: "R1",
          riskLevel: "medium",
          citationIds: ["P1"],
        }),
      ],
    }),
  );
  const result = check(answer);
  assert(
    "11 P id in citationIds rejected",
    !result.valid && hasCode(result, "REVIEW_CONSISTENCY_CITATION_INVALID"),
  );
}

// 12. 原文摘录为空
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [
        makeItem({
          id: "R1",
          riskLevel: "medium",
          policyExcerpt: "",
        }),
      ],
    }),
  );
  const result = check(answer);
  assert(
    "12 empty excerpt rejected",
    !result.valid && hasCode(result, "REVIEW_CONSISTENCY_EXCERPT_INVALID"),
  );
}

// 13. 有事实缺口但总体 low
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "low" })],
      factualGaps: ["需补充适用对象"],
    }),
  );
  answer.overallRisk = "low";
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      reasonCode: "HAS_LOW_RISK_ITEM",
    };
  }
  const result = check(answer);
  assert(
    "13 factualGaps with low overall rejected",
    !result.valid &&
      (hasCode(result, "REVIEW_CONSISTENCY_FACT_GAP_RISK_TOO_LOW") ||
        hasCode(result, "REVIEW_CONSISTENCY_OVERALL_RISK_MISMATCH")),
  );
}

// 14. 有待核实例外但总体 low
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "low" })],
      exceptionsToVerify: ["例外待核实"],
    }),
  );
  answer.overallRisk = "low";
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      reasonCode: "HAS_LOW_RISK_ITEM",
    };
  }
  const result = check(answer);
  assert(
    "14 exception with low overall rejected",
    !result.valid &&
      (hasCode(result, "REVIEW_CONSISTENCY_EXCEPTION_RISK_TOO_LOW") ||
        hasCode(result, "REVIEW_CONSISTENCY_OVERALL_RISK_MISMATCH")),
  );
}

// 15. NO_IDENTIFIED_RISK 同时存在风险事项
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "low" })],
    }),
  );
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      reasonCode: "NO_IDENTIFIED_RISK",
      counts: { high: 0, medium: 0, low: 0 },
    };
  }
  answer.overallRisk = "low";
  const result = check(answer);
  assert(
    "15 NO_IDENTIFIED_RISK with items rejected",
    !result.valid &&
      hasCode(result, "REVIEW_CONSISTENCY_NO_RISK_CONTRADICTION"),
  );
}

// 16. insufficient_evidence 同时存在高风险
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "insufficient_evidence",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
      factualGaps: ["相关现行规范文本"],
    }),
    { insufficientEvidence: true },
  );
  // finalize with insufficientEvidence forces overall insufficient and clears logic —
  // force contradictory state: keep high item + insufficient overall + meta
  answer.overallRisk = "insufficient_evidence";
  answer.riskItems = [makeItem({ id: "R1", riskLevel: "high" })];
  answer.riskAssessmentMeta = {
    ruleVersion: "FCR-RISK-1.0",
    reasonCode: "INSUFFICIENT_EVIDENCE",
    counts: { high: 1, medium: 0, low: 0 },
  };
  const result = check(answer, { insufficientEvidence: true });
  assert(
    "16 insufficient_evidence with high item rejected",
    !result.valid &&
      hasCode(
        result,
        "REVIEW_CONSISTENCY_INSUFFICIENT_EVIDENCE_CONTRADICTION",
      ),
  );
}

// 17. 无 meta 旧结果兼容
{
  const legacy = baseAnswer({
    overallRisk: "medium",
    riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
  });
  delete legacy.riskAssessmentMeta;
  const result = check(legacy);
  assert(
    "17 legacy without meta compatible",
    result.valid,
    JSON.stringify(result.errors),
  );
}

// 18. 正常结果不得误报（含中风险 + 事实缺口）
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "medium" })],
      factualGaps: ["需核实实施期限"],
      exceptionsToVerify: [],
      citedSourceIds: ["S1"],
    }),
  );
  const result = check(answer);
  assert(
    "18 normal result no false positive",
    result.valid,
    JSON.stringify(result.errors),
  );
}

// 19. 证据不足结果通过一致性（生产 buildInsufficientEvidencePayload 形态）
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "insufficient_evidence",
      riskItems: [],
      factualGaps: [
        "相关现行规范文本",
        "政策制定法律依据",
        "奖励、限制或准入条件的完整内容",
      ],
      recommendations: [
        "补充相关规范文件后重新审查",
        "核实政策依据与适用对象",
      ],
    }),
    { insufficientEvidence: true },
  );
  const result = check(answer, { insufficientEvidence: true });
  assert("19 insufficient evidence passes", result.valid);
}

// --- 保存门禁（simulateReviewSaveGate，无数据库） ---

// 20–23. 正常结果允许保存
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  assertSaveGate("20 save gate high risk allows save", check(answer), true);
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "medium" })],
    }),
  );
  assertSaveGate("21 save gate medium risk allows save", check(answer), true);
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "high",
      riskItems: [makeItem({ id: "R1", riskLevel: "low" })],
    }),
  );
  assertSaveGate("22 save gate low risk allows save", check(answer), true);
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "insufficient_evidence",
      riskItems: [],
      factualGaps: ["相关现行规范文本"],
    }),
    { insufficientEvidence: true },
  );
  assertSaveGate(
    "23 save gate insufficient evidence allows save",
    check(answer, { insufficientEvidence: true }),
    true,
  );
}

// 24–29. 不一致结果阻止保存
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  answer.overallRisk = "medium";
  assertSaveGate(
    "24 save gate high item / medium overall blocks save",
    check(answer),
    false,
  );
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      counts: { high: 0, medium: 9, low: 0 },
    };
  }
  assertSaveGate(
    "25 save gate count mismatch blocks save",
    check(answer),
    false,
  );
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      reasonCode: "HAS_LOW_RISK_ITEM",
    };
  }
  assertSaveGate(
    "26 save gate reasonCode mismatch blocks save",
    check(answer),
    false,
  );
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [
        makeItem({
          id: "R1",
          riskLevel: "medium",
          policySegmentIds: ["P99"],
          policyExcerpt: "伪造摘录",
        }),
      ],
    }),
  );
  assertSaveGate(
    "27 save gate invalid P blocks save",
    check(answer),
    false,
  );
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [
        makeItem({
          id: "R1",
          riskLevel: "medium",
          citationIds: ["S99"],
        }),
      ],
    }),
  );
  assertSaveGate(
    "28 save gate invalid S blocks save",
    check(answer),
    false,
  );
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "low" })],
      factualGaps: ["需补充适用对象"],
    }),
  );
  answer.overallRisk = "low";
  if (answer.riskAssessmentMeta) {
    answer.riskAssessmentMeta = {
      ...answer.riskAssessmentMeta,
      reasonCode: "HAS_LOW_RISK_ITEM",
    };
  }
  assertSaveGate(
    "29 save gate factualGaps with low overall blocks save",
    check(answer),
    false,
  );
}

// 30–31. 门禁失败时不调用 complete、应标记 failed 错误码
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  answer.overallRisk = "medium";
  const gate = simulateReviewSaveGate(check(answer));
  assert(
    "30 save gate failure does not call complete RPC",
    !gate.completeCalled,
  );
}
{
  const answer = finalize(
    baseAnswer({
      overallRisk: "low",
      riskItems: [makeItem({ id: "R1", riskLevel: "high" })],
    }),
  );
  answer.overallRisk = "medium";
  const gate = simulateReviewSaveGate(check(answer));
  assert(
    "31 save gate failure uses REVIEW_CONSISTENCY_VALIDATION_FAILED",
    gate.failCode === REVIEW_CONSISTENCY_VALIDATION_FAILED_CODE,
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
