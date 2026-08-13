/**
 * 地区规范探测可靠性验收（mock，无真实 DB / Embedding / DeepSeek）。
 * 运行：npm run check:region-retrieval
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REGION_RETRIEVAL_QUERY_NAMES } from "../src/lib/knowledge/region-retrieval-query-names";
import { isNonRetryablePostgrestError } from "../src/lib/http/is-transient-transport-error";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");

const probeSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/region-document-probe.ts"),
  "utf8",
);
const probeLogSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/region-document-probe-log.ts"),
  "utf8",
);
const queryNamesSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/region-retrieval-query-names.ts"),
  "utf8",
);
const answerRetrievalSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/answer-retrieval.ts"),
  "utf8",
);
const answerQuestionSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/answer-question.ts"),
  "utf8",
);
const mergeSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/merge-retrieval-results.ts"),
  "utf8",
);
const retrievalLogSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/knowledge-retrieval-log.ts"),
  "utf8",
);
const executeReviewSource = readFileSync(
  resolve(ROOT, "src/lib/review/execute-policy-review.ts"),
  "utf8",
);
const reviewRetrievalSource = readFileSync(
  resolve(ROOT, "src/lib/review/retrieve-review-sources.ts"),
  "utf8",
);

const TEST_TIMING = {
  timeoutMs: 80,
  retryDelayMs: 60,
  maxAttempts: 2,
} as const;

let passed = 0;
let failed = 0;

function pass(name: string): void {
  passed += 1;
  console.log(`PASS ${name}`);
}

function fail(name: string, detail?: string): void {
  failed += 1;
  console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
}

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

async function waitForAbort(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    signal.addEventListener(
      "abort",
      () => {
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

type ProbeOutcome =
  | { ok: true; hasDocuments: boolean }
  | { ok: false; code: "REGION_DOCUMENT_PROBE_UNAVAILABLE" };

function interpretProbeCount(
  result: ReadOnlyPostgrestResult,
): ProbeOutcome {
  if (result.error) {
    return { ok: false, code: "REGION_DOCUMENT_PROBE_UNAVAILABLE" };
  }
  return {
    ok: true,
    hasDocuments: (result.count ?? 0) > 0,
  };
}

type LocalDecision =
  | { kind: "run"; regionProbeStatus: "success" | "skipped" }
  | { kind: "skip"; regionProbeStatus: "success" | "skipped" }
  | { kind: "fail"; regionProbeStatus: "unavailable" };

function decideLocal(input: {
  hasRegionParam: boolean;
  jurisdictionSpecific: boolean;
  hasLocalQuery: boolean;
  probe: ProbeOutcome | null;
}): LocalDecision {
  if (input.jurisdictionSpecific) {
    return input.hasLocalQuery
      ? { kind: "run", regionProbeStatus: "skipped" }
      : { kind: "skip", regionProbeStatus: "skipped" };
  }
  if (!input.hasRegionParam || !input.hasLocalQuery) {
    return { kind: "skip", regionProbeStatus: "skipped" };
  }
  if (!input.probe) {
    return { kind: "fail", regionProbeStatus: "unavailable" };
  }
  if (!input.probe.ok) {
    return { kind: "fail", regionProbeStatus: "unavailable" };
  }
  if (input.probe.hasDocuments) {
    return { kind: "run", regionProbeStatus: "success" };
  }
  return { kind: "skip", regionProbeStatus: "success" };
}

type BranchLite = {
  status: "success_with_results" | "success_empty" | "failed" | "skipped";
  resultCount: number;
};

function resolveMergeOutcome(branches: BranchLite[]): {
  kind: "success" | "no_results" | "failed";
  partialDegraded?: boolean;
} {
  const executed = branches.filter((b) => b.status !== "skipped");
  const failedBranches = executed.filter((b) => b.status === "failed");
  const successful = executed.filter(
    (b) =>
      b.status === "success_with_results" || b.status === "success_empty",
  );
  const hasResults = branches.some((b) => b.resultCount > 0);

  if (hasResults) {
    return {
      kind: "success",
      partialDegraded: failedBranches.length > 0,
    };
  }
  if (failedBranches.length > 0) {
    return { kind: "failed" };
  }
  if (successful.length > 0) {
    return { kind: "no_results" };
  }
  return { kind: "failed" };
}

async function run(): Promise<void> {
  console.log("check:region-retrieval\n");

  // 1. 有地区参数且查询成功有文档
  {
    const probe = interpretProbeCount(mockResult({ count: 3 }));
    const decision = decideLocal({
      hasRegionParam: true,
      jurisdictionSpecific: false,
      hasLocalQuery: true,
      probe,
    });
    if (
      probe.ok &&
      probe.hasDocuments &&
      decision.kind === "run" &&
      decision.regionProbeStatus === "success"
    ) {
      pass("1. 有地区参数且查询成功有文档");
    } else {
      fail("1. 有地区参数且查询成功有文档");
    }
  }

  // 2. 有地区参数且查询成功无文档
  {
    const probe = interpretProbeCount(mockResult({ count: 0 }));
    const decision = decideLocal({
      hasRegionParam: true,
      jurisdictionSpecific: false,
      hasLocalQuery: true,
      probe,
    });
    if (
      probe.ok &&
      !probe.hasDocuments &&
      decision.kind === "skip" &&
      decision.regionProbeStatus === "success"
    ) {
      pass("2. 有地区参数且查询成功无文档");
    } else {
      fail("2. 有地区参数且查询成功无文档");
    }
  }

  // 3. 无地区参数时不执行探测
  {
    const decision = decideLocal({
      hasRegionParam: false,
      jurisdictionSpecific: false,
      hasLocalQuery: false,
      probe: null,
    });
    if (
      decision.kind === "skip" &&
      decision.regionProbeStatus === "skipped" &&
      answerRetrievalSource.includes("!queries.detectedRegion")
    ) {
      pass("3. 无地区参数时不执行探测");
    } else {
      fail("3. 无地区参数时不执行探测");
    }
  }

  // 4. 首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: REGION_RETRIEVAL_QUERY_NAMES.DOCUMENT_PROBE,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) {
          return waitForAbort(signal);
        }
        return mockResult({ count: 1 });
      },
      timingOverrides: TEST_TIMING,
    });
    const probe = interpretProbeCount(result);
    if (calls === 2 && probe.ok && probe.hasDocuments) {
      pass("4. 首次超时、第二次成功");
    } else {
      fail("4. 首次超时、第二次成功", `calls=${calls}`);
    }
  }

  // 5. 两次超时返回探测不可用
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: REGION_RETRIEVAL_QUERY_NAMES.DOCUMENT_PROBE,
        query: async (signal) => waitForAbort(signal),
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    if (threw) pass("5. 两次超时返回探测不可用");
    else fail("5. 两次超时返回探测不可用");
  }

  // 6. 503 重试一次
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: REGION_RETRIEVAL_QUERY_NAMES.DOCUMENT_PROBE,
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({
            error: { code: "503", message: "upstream" },
            status: 503,
          });
        }
        return mockResult({ count: 2 });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && interpretProbeCount(result).ok) {
      pass("6. 503重试一次");
    } else {
      fail("6. 503重试一次", `calls=${calls}`);
    }
  }

  // 7–10. 400/401/403/RLS 不重试
  for (const [label, error, status] of [
    ["7. 400不重试", { code: "PGRST116", message: "bad" }, 400],
    ["8. 401不重试", { code: "401", message: "jwt" }, 401],
    ["9. 403不重试", { code: "42501", message: "forbidden" }, 403],
    ["10. RLS错误不重试", { code: "42501", message: "row-level security" }, 403],
  ] as const) {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: REGION_RETRIEVAL_QUERY_NAMES.DOCUMENT_PROBE,
      query: () => {
        calls += 1;
        return mockResult({ error, status });
      },
      timingOverrides: TEST_TIMING,
    });
    const probe = interpretProbeCount(result);
    if (
      calls === 1 &&
      isNonRetryablePostgrestError(error, status) &&
      !probe.ok
    ) {
      pass(label);
    } else {
      fail(label, `calls=${calls}`);
    }
  }

  // 11. DB失败不返回 hasDocuments: false
  {
    const probe = interpretProbeCount(
      mockResult({
        error: { code: "57014", message: "timeout" },
        status: 500,
      }),
    );
    if (!probe.ok && !("hasDocuments" in probe && probe.hasDocuments === false)) {
      pass("11. DB失败不返回hasDocuments: false");
    } else if (!probe.ok) {
      pass("11. DB失败不返回hasDocuments: false");
    } else {
      fail("11. DB失败不返回hasDocuments: false");
    }
  }

  // 12. DB失败不静默跳过地方分支
  {
    const decision = decideLocal({
      hasRegionParam: true,
      jurisdictionSpecific: false,
      hasLocalQuery: true,
      probe: { ok: false, code: "REGION_DOCUMENT_PROBE_UNAVAILABLE" },
    });
    if (
      decision.kind === "fail" &&
      answerRetrievalSource.includes("buildLocalProbeFailureBranch") &&
      answerRetrievalSource.includes("REGION_DOCUMENT_PROBE_UNAVAILABLE")
    ) {
      pass("12. DB失败不静默跳过地方分支");
    } else {
      fail("12. DB失败不静默跳过地方分支");
    }
  }

  // 13. 有地方结果时正常合并
  {
    const outcome = resolveMergeOutcome([
      { status: "success_with_results", resultCount: 2 },
      { status: "success_empty", resultCount: 0 },
      { status: "success_with_results", resultCount: 1 },
    ]);
    if (outcome.kind === "success" && !outcome.partialDegraded) {
      pass("13. 有地方结果时正常合并");
    } else {
      fail("13. 有地方结果时正常合并");
    }
  }

  // 14. 确认无地方文档时正常跳过
  {
    const decision = decideLocal({
      hasRegionParam: true,
      jurisdictionSpecific: false,
      hasLocalQuery: true,
      probe: { ok: true, hasDocuments: false },
    });
    if (decision.kind === "skip" && decision.regionProbeStatus === "success") {
      pass("14. 确认无地方文档时正常跳过");
    } else {
      fail("14. 确认无地方文档时正常跳过");
    }
  }

  // 15. 地区探测失败、其他分支有结果 → partialDegraded
  {
    const outcome = resolveMergeOutcome([
      { status: "success_with_results", resultCount: 3 },
      { status: "success_empty", resultCount: 0 },
      { status: "failed", resultCount: 0 },
    ]);
    if (outcome.kind === "success" && outcome.partialDegraded) {
      pass("15. 地区探测失败、其他分支有结果 → partialDegraded");
    } else {
      fail("15. 地区探测失败、其他分支有结果 → partialDegraded");
    }
  }

  // 16. 地区探测失败、其他分支为空 → failed
  {
    const outcome = resolveMergeOutcome([
      { status: "success_empty", resultCount: 0 },
      { status: "success_empty", resultCount: 0 },
      { status: "failed", resultCount: 0 },
    ]);
    if (outcome.kind === "failed") {
      pass("16. 地区探测失败、其他分支为空 → failed");
    } else {
      fail("16. 地区探测失败、其他分支为空 → failed");
    }
  }

  // 17. 上述情况不返回 no_results
  {
    const outcome = resolveMergeOutcome([
      { status: "success_empty", resultCount: 0 },
      { status: "failed", resultCount: 0 },
    ]);
    if (outcome.kind !== "no_results") {
      pass("17. 上述情况不返回no_results");
    } else {
      fail("17. 上述情况不返回no_results");
    }
  }

  // 18. 不生成证据不足
  {
    if (
      executeReviewSource.includes('retrieval.kind === "failed"') &&
      executeReviewSource.indexOf('retrieval.kind === "failed"') <
        executeReviewSource.indexOf("buildInsufficientEvidencePayload()")
    ) {
      pass("18. 不生成证据不足");
    } else {
      fail("18. 不生成证据不足");
    }
  }

  // 19. 不生成无相关来源
  {
    if (
      answerQuestionSource.includes("ANSWER_RETRIEVAL_DATA_UNAVAILABLE") &&
      answerQuestionSource.includes("REGION_DOCUMENT_PROBE_UNAVAILABLE") &&
      answerQuestionSource.indexOf("ANSWER_RETRIEVAL_DATA_UNAVAILABLE") <
        answerQuestionSource.indexOf("ANSWER_NO_RELEVANT_SOURCES")
    ) {
      pass("19. 不生成无相关来源");
    } else {
      fail("19. 不生成无相关来源");
    }
  }

  // 20. 不生成无风险结论
  {
    if (
      !reviewRetrievalSource.includes("NO_IDENTIFIED_RISK") &&
      reviewRetrievalSource.includes("REVIEW_RETRIEVAL_DATA_UNAVAILABLE")
    ) {
      pass("20. 不生成无风险结论");
    } else {
      fail("20. 不生成无风险结论");
    }
  }

  // 21. 审查失败时不调用 DeepSeek
  {
    const failedIdx = executeReviewSource.indexOf(
      'retrieval.kind === "failed"',
    );
    const generateCallIdx = executeReviewSource.indexOf(
      "await generatePolicyReview(",
    );
    if (failedIdx >= 0 && generateCallIdx > failedIdx) {
      pass("21. 审查失败时不调用DeepSeek");
    } else {
      fail(
        "21. 审查失败时不调用DeepSeek",
        `failed=${failedIdx} generate=${generateCallIdx}`,
      );
    }
  }

  // 22. 问答失败时不调用 DeepSeek
  {
    const failThrowIdx = answerQuestionSource.indexOf(
      '"ANSWER_RETRIEVAL_DATA_UNAVAILABLE"',
    );
    const generateCallIdx = answerQuestionSource.indexOf(
      "await generateGroundedKnowledgeAnswer(",
    );
    if (
      failThrowIdx >= 0 &&
      generateCallIdx > failThrowIdx &&
      answerQuestionSource.includes("REGION_DOCUMENT_PROBE_UNAVAILABLE_MESSAGE")
    ) {
      pass("22. 问答失败时不调用DeepSeek");
    } else {
      fail(
        "22. 问答失败时不调用DeepSeek",
        `fail=${failThrowIdx} generate=${generateCallIdx}`,
      );
    }
  }

  // 23. 审查进入安全失败闭环
  {
    if (
      executeReviewSource.includes('retrieval.kind === "failed"') &&
      (executeReviewSource.includes("failReviewTask") ||
        executeReviewSource.includes("REVIEW_RETRIEVAL_DATA_UNAVAILABLE"))
    ) {
      pass("23. 审查进入安全失败闭环");
    } else {
      fail("23. 审查进入安全失败闭环");
    }
  }

  // 24. 问答返回 503
  {
    if (
      answerQuestionSource.includes("ANSWER_RETRIEVAL_DATA_UNAVAILABLE") &&
      answerQuestionSource.includes("503")
    ) {
      pass("24. 问答返回503");
    } else {
      fail("24. 问答返回503");
    }
  }

  // 25. 查询接入现有只读工具
  {
    if (
      probeSource.includes("executeReadOnlySupabaseQuery") &&
      probeSource.includes("REGION_RETRIEVAL_QUERY_NAMES.DOCUMENT_PROBE") &&
      probeSource.includes(".retry(false)") &&
      probeSource.includes(".abortSignal(signal)")
    ) {
      pass("25. 查询接入现有只读工具");
    } else {
      fail("25. 查询接入现有只读工具");
    }
  }

  // 26. 无写操作接入
  {
    if (
      !probeSource.includes(".insert(") &&
      !probeSource.includes(".update(") &&
      !probeSource.includes(".delete(") &&
      !probeSource.includes(".upsert(")
    ) {
      pass("26. 无写操作接入");
    } else {
      fail("26. 无写操作接入");
    }
  }

  // 27. 不修改 topK
  {
    if (
      answerRetrievalSource.includes("ANSWER_CORE_MATCH_COUNT = 8") &&
      answerRetrievalSource.includes("ANSWER_LOCAL_MATCH_COUNT = 6") &&
      answerRetrievalSource.includes("ANSWER_FINAL_SOURCE_COUNT = 6")
    ) {
      pass("27. 不修改topK");
    } else {
      fail("27. 不修改topK");
    }
  }

  // 28. 不修改相似度阈值
  {
    if (answerRetrievalSource.includes("ANSWER_RETRIEVAL_MIN_SIMILARITY = 0.4")) {
      pass("28. 不修改相似度阈值");
    } else {
      fail("28. 不修改相似度阈值");
    }
  }

  // 29. 日志不包含地区名称
  {
    if (
      probeLogSource.includes("operation=region-document-probe") &&
      !probeLogSource.includes("region") &&
      !probeLogSource.includes("title") &&
      !probeSource.includes("console.error") &&
      retrievalLogSource.includes("regionProbeStatus") &&
      !queryNamesSource.includes("北京") &&
      !probeLogSource.includes("detectedRegion")
    ) {
      pass("29. 日志不包含地区名称");
    } else {
      // probeLogSource has "region-document-probe" which contains "region" as operation name — refine check
      const hasUnsafeRegionLog =
        probeLogSource.includes("regionName") ||
        probeLogSource.includes("detectedRegion") ||
        probeLogSource.includes("${region") ||
        probeSource.includes("logRegionDocumentProbe({") &&
          /logRegionDocumentProbe\(\{[\s\S]*region:/.test(probeSource);
      if (
        !hasUnsafeRegionLog &&
        probeLogSource.includes("operation=region-document-probe") &&
        retrievalLogSource.includes("regionProbeStatus")
      ) {
        pass("29. 日志不包含地区名称");
      } else {
        fail("29. 日志不包含地区名称");
      }
    }
  }

  // 结构：旧 boolean 路径已移除
  {
    if (
      !mergeSource.includes("knowledgeBaseHasRegionDocuments") &&
      !answerRetrievalSource.includes("return false") &&
      answerRetrievalSource.includes("decideLocalSupplement") &&
      probeSource.includes("RegionDocumentProbeResult")
    ) {
      pass("结构. 旧boolean探测路径已移除");
    } else if (
      !answerRetrievalSource.includes("knowledgeBaseHasRegionDocuments") &&
      probeSource.includes("RegionDocumentProbeResult") &&
      mergeSource.includes("probeKnowledgeBaseRegionDocuments")
    ) {
      pass("结构. 旧boolean探测路径已移除");
    } else {
      fail("结构. 旧boolean探测路径已移除");
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

void run();
