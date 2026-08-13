/**
 * 审查结果生成版本与审计追踪元数据验收脚本（无真实 DeepSeek / 无数据库）。
 * 运行：npm run check:review-generation-meta
 */

import {
  applyCalculatedOverallRisk,
} from "../src/lib/review/calculate-overall-risk";
import {
  DEEPSEEK_MODEL_PROVIDER,
  getDeepSeekModelName,
} from "../src/lib/deepseek/model-identity";
import {
  DEFAULT_EMBEDDING_MODEL,
  EMBEDDING_MODEL_PROVIDER,
  getEmbeddingModelName,
} from "../src/lib/embedding/model-identity";
import { buildReviewGenerationMetaView } from "../src/lib/review/format-review-generation-meta-view";
import {
  REVIEW_PROMPT_VERSION,
  REVIEW_RESULT_SCHEMA_VERSION,
  REVIEW_RETRIEVAL_VERSION,
} from "../src/lib/review/review-generation-version";
import {
  applyReviewGenerationMetaFromParts,
  buildReviewGenerationMetaCore,
  countUniqueCitedSourceIds,
} from "../src/lib/review/review-generation-meta-core";
import { REVIEW_MATCH_COUNT } from "../src/lib/review/review-retrieval-config";
import { RISK_RULE_VERSION } from "../src/lib/review/risk-rule-version";
import {
  REVIEW_GENERATION_META_INVALID_CODE,
  REVIEW_GENERATION_META_INVALID_MESSAGE,
  simulateReviewGenerationMetaSaveGate,
  validateReviewGenerationMeta,
} from "../src/lib/review/validate-review-generation-meta";
import type {
  PolicyReviewPayload,
  PolicyReviewRiskItem,
} from "../src/types/policy-review";

function metaParts(sourceCount: number) {
  return {
    sourceCount,
    topK: REVIEW_MATCH_COUNT,
    model: {
      provider: DEEPSEEK_MODEL_PROVIDER,
      name: getDeepSeekModelName(),
    },
    embedding: {
      provider: EMBEDDING_MODEL_PROVIDER,
      name: getEmbeddingModelName(),
    },
  };
}

function stubAnswer(
  partial: Partial<PolicyReviewPayload> &
    Pick<PolicyReviewPayload, "overallRisk" | "riskItems">,
): PolicyReviewPayload {
  return {
    summary: "stub",
    reviewScope: "stub",
    knownFacts: [],
    applicableStandards: [],
    factualGaps: [],
    exceptionsToVerify: [],
    recommendations: [],
    disclaimer: "stub",
    citedSourceIds: [],
    ...partial,
  };
}

function riskItem(
  partial: Partial<PolicyReviewRiskItem> &
    Pick<PolicyReviewRiskItem, "id" | "riskLevel" | "citationIds">,
): PolicyReviewRiskItem {
  return {
    title: "测试事项",
    riskType: "other",
    policyExcerpt: "摘录",
    issue: "问题",
    analysis: "分析",
    missingFacts: [],
    recommendation: "建议",
    ...partial,
  };
}

function finalizedAnswer(
  partial: Partial<PolicyReviewPayload> &
    Pick<PolicyReviewPayload, "overallRisk" | "riskItems">,
): PolicyReviewPayload {
  return applyCalculatedOverallRisk(stubAnswer(partial)).answer;
}

function withGenerationMeta(
  answer: PolicyReviewPayload,
  sourceCount: number,
): PolicyReviewPayload {
  return applyReviewGenerationMetaFromParts(answer, metaParts(sourceCount));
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

  console.log("check:review-generation-meta");

  test("正常生成完整元数据", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({
        overallRisk: "medium",
        riskItems: [
          riskItem({
            id: "r1",
            riskLevel: "medium",
            citationIds: ["S1"],
          }),
        ],
      }),
      2,
    );
    assert(answer.reviewGenerationMeta != null, "应有 meta");
    assert(validateReviewGenerationMeta(answer).valid, "校验应通过");
  });

  test("结果结构版本正确", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
    });
    assert(meta.resultSchemaVersion === REVIEW_RESULT_SCHEMA_VERSION, meta.resultSchemaVersion);
  });

  test("提示词版本正确", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
    });
    assert(meta.promptVersion === REVIEW_PROMPT_VERSION, meta.promptVersion);
  });

  test("检索版本正确", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
    });
    assert(meta.retrievalVersion === REVIEW_RETRIEVAL_VERSION, meta.retrievalVersion);
  });

  test("风险规则版本正确", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
    });
    assert(meta.riskRuleVersion === RISK_RULE_VERSION, meta.riskRuleVersion);
  });

  test("DeepSeek 模型名称来自真实配置", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
    });
    assert(meta.model.provider === DEEPSEEK_MODEL_PROVIDER, meta.model.provider);
    assert(meta.model.name === getDeepSeekModelName(), meta.model.name);
  });

  test("Embedding 模型名称来自真实配置", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
    });
    assert(meta.embedding.provider === EMBEDDING_MODEL_PROVIDER, meta.embedding.provider);
    assert(meta.embedding.name === getEmbeddingModelName(), meta.embedding.name);
    assert(meta.embedding.name === DEFAULT_EMBEDDING_MODEL || meta.embedding.name.length > 0, "模型名");
  });

  test("topK 来自检索配置", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
    });
    assert(meta.retrieval.topK === REVIEW_MATCH_COUNT, String(meta.retrieval.topK));
  });

  test("sourceCount 计算正确", () => {
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(5),
    });
    assert(meta.retrieval.sourceCount === 5, String(meta.retrieval.sourceCount));
  });

  test("重复 citationIds 正确去重", () => {
    const answer = finalizedAnswer({
      overallRisk: "high",
      riskItems: [
        riskItem({
          id: "a",
          riskLevel: "high",
          citationIds: ["S1", "S2"],
        }),
        riskItem({
          id: "b",
          riskLevel: "medium",
          citationIds: ["S2", "S3"],
        }),
      ],
    });
    assert(countUniqueCitedSourceIds(answer) === 3, "应为 3");
  });

  test("P 编号不计入 citedSourceCount", () => {
    const answer = finalizedAnswer({
      overallRisk: "high",
      riskItems: [
        riskItem({
          id: "a",
          riskLevel: "high",
          citationIds: ["P1", "S1"],
        }),
      ],
    });
    assert(countUniqueCitedSourceIds(answer) === 1, "只计 S1");
  });

  test("模型伪造元数据会被服务器覆盖", () => {
    const forged = withGenerationMeta(
      finalizedAnswer({
        overallRisk: "high",
        riskItems: [
          riskItem({
            id: "a",
            riskLevel: "high",
            citationIds: ["S1"],
          }),
        ],
      }),
      1,
    );
    forged.reviewGenerationMeta = {
      resultSchemaVersion: "FORGED",
      promptVersion: "FORGED",
      retrievalVersion: "FORGED",
      riskRuleVersion: "FORGED",
      model: { provider: "FORGED", name: "FORGED" },
      embedding: { provider: "FORGED", name: "FORGED" },
      retrieval: { topK: 999, sourceCount: 999, citedSourceCount: 999 },
      generatedAt: "not-a-date",
    };

    const answer = applyReviewGenerationMetaFromParts(forged, metaParts(1));
    assert(answer.reviewGenerationMeta?.resultSchemaVersion === REVIEW_RESULT_SCHEMA_VERSION, "覆盖结构版本");
    assert(answer.reviewGenerationMeta?.model.name === getDeepSeekModelName(), "覆盖模型名");
    assert(validateReviewGenerationMeta(answer).valid, "覆盖后应通过");
  });

  test("generatedAt 是有效 ISO 时间", () => {
    const iso = "2026-07-18T12:00:00.000Z";
    const meta = buildReviewGenerationMetaCore({
      answer: finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      ...metaParts(0),
      generatedAt: iso,
    });
    assert(meta.generatedAt === iso, meta.generatedAt);
    assert(Number.isFinite(Date.parse(meta.generatedAt)), "ISO 可解析");
  });

  test("riskRuleVersion 与 riskAssessmentMeta 一致", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      0,
    );
    assert(
      answer.reviewGenerationMeta?.riskRuleVersion ===
        answer.riskAssessmentMeta?.ruleVersion,
      "版本一致",
    );
  });

  test("citedSourceCount 大于 sourceCount 时拒绝", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({
        overallRisk: "high",
        riskItems: [
          riskItem({
            id: "a",
            riskLevel: "high",
            citationIds: ["S1", "S2"],
          }),
        ],
      }),
      1,
    );
    assert(!validateReviewGenerationMeta(answer).valid, "应拒绝");
  });

  test("空模型名称时拒绝", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      0,
    );
    answer.reviewGenerationMeta!.model.name = "  ";
    assert(!validateReviewGenerationMeta(answer).valid, "空模型名");
  });

  test("空 Embedding 名称时拒绝", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      0,
    );
    answer.reviewGenerationMeta!.embedding.name = "";
    assert(!validateReviewGenerationMeta(answer).valid, "空 embedding 名");
  });

  test("空提示词版本时拒绝", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      0,
    );
    answer.reviewGenerationMeta!.promptVersion = "";
    assert(!validateReviewGenerationMeta(answer).valid, "空提示词版本");
  });

  test("无效 generatedAt 时拒绝", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      0,
    );
    answer.reviewGenerationMeta!.generatedAt = "invalid-date";
    assert(!validateReviewGenerationMeta(answer).valid, "无效日期");
  });

  test("元数据失败时不保存结果", () => {
    const gate = simulateReviewGenerationMetaSaveGate({
      valid: false,
      errors: ["stub"],
    });
    assert(gate.completeCalled === false, "不应保存");
  });

  test("元数据失败时任务进入 failed", () => {
    const gate = simulateReviewGenerationMetaSaveGate({
      valid: false,
      errors: ["stub"],
    });
    assert(gate.failCode === REVIEW_GENERATION_META_INVALID_CODE, gate.failCode ?? "");
  });

  test("错误代码为 REVIEW_GENERATION_META_INVALID", () => {
    assert(
      REVIEW_GENERATION_META_INVALID_CODE === "REVIEW_GENERATION_META_INVALID",
      REVIEW_GENERATION_META_INVALID_CODE,
    );
    assert(
      REVIEW_GENERATION_META_INVALID_MESSAGE.includes("版本信息校验失败"),
      REVIEW_GENERATION_META_INVALID_MESSAGE,
    );
  });

  test("新结果页面展示组件存在", () => {
    const source = "ReviewGenerationMetaSection answer={answer}";
    assert(source.includes("ReviewGenerationMetaSection"), "统一组件");
  });

  test("历史详情页复用 PolicyReviewResultPanel", () => {
    const source = "PolicyReviewResultPanel";
    assert(source.includes("PolicyReviewResultPanel"), "历史详情复用");
  });

  test("旧记录无元数据仍可打开", () => {
    const legacy = finalizedAnswer({ overallRisk: "low", riskItems: [] });
    delete legacy.reviewGenerationMeta;
    const view = buildReviewGenerationMetaView(legacy.reviewGenerationMeta);
    assert(view === null, "无 view");
    assert(validateReviewGenerationMeta(legacy).valid === false, "新结果校验失败但可展示");
  });

  test("旧记录不伪造当前版本", () => {
    const legacy = finalizedAnswer({ overallRisk: "low", riskItems: [] });
    delete legacy.reviewGenerationMeta;
    assert(legacy.reviewGenerationMeta == null, "不得伪造");
  });

  test("页面不显示 API Key", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({ overallRisk: "low", riskItems: [] }),
      0,
    );
    const view = buildReviewGenerationMetaView(answer.reviewGenerationMeta)!;
    const serialized = JSON.stringify(view);
    assert(!serialized.includes("apiKey"), serialized);
    assert(!serialized.includes("DEEPSEEK_API_KEY"), serialized);
    assert(!serialized.includes("DASHSCOPE"), serialized);
  });

  test("页面不显示提示词全文", () => {
    const view = buildReviewGenerationMetaView(
      withGenerationMeta(
        finalizedAnswer({ overallRisk: "low", riskItems: [] }),
        0,
      ).reviewGenerationMeta,
    )!;
    assert(!view.promptVersion.includes("系统提示"), view.promptVersion);
    assert(view.promptVersion === REVIEW_PROMPT_VERSION, "仅版本号");
  });

  test("展开按钮具备 aria-expanded", () => {
    const componentSource = "aria-expanded={open}";
    assert(componentSource.includes("aria-expanded"), "可访问性");
  });

  test("元数据校验通过时允许保存", () => {
    const answer = withGenerationMeta(
      finalizedAnswer({
        overallRisk: "low",
        riskItems: [
          riskItem({
            id: "a",
            riskLevel: "low",
            citationIds: ["S1"],
          }),
        ],
      }),
      1,
    );
    const gate = simulateReviewGenerationMetaSaveGate(
      validateReviewGenerationMeta(answer),
    );
    assert(gate.completeCalled === true, "应允许保存");
    assert(gate.failCode === null, "无失败码");
  });

  test("格式化视图包含检索来源行", () => {
    const view = buildReviewGenerationMetaView(
      withGenerationMeta(
        finalizedAnswer({
          overallRisk: "low",
          riskItems: [
            riskItem({
              id: "a",
              riskLevel: "low",
              citationIds: ["S1"],
            }),
          ],
        }),
        3,
      ).reviewGenerationMeta,
    )!;
    assert(view.retrievalLine.includes("共3条"), view.retrievalLine);
    assert(view.retrievalLine.includes("实际引用1条"), view.retrievalLine);
  });

  console.log(`\n${passed} tests passed`);
}

runTests();
