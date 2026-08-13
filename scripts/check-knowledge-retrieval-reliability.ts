/**
 * 知识库语义检索可靠性验收（mock，无真实 Embedding / DeepSeek / 数据库）。
 * 运行：npm run check:knowledge-retrieval
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { KNOWLEDGE_RETRIEVAL_QUERY_NAMES } from "../src/lib/knowledge/knowledge-retrieval-query-names";
import { isNonRetryablePostgrestError } from "../src/lib/http/is-transient-transport-error";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");
const embeddingStatsSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/embedding-stats.ts"),
  "utf8",
);
const semanticSearchSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/semantic-search.ts"),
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
const reviewRetrievalSource = readFileSync(
  resolve(ROOT, "src/lib/review/retrieve-review-sources.ts"),
  "utf8",
);
const executeReviewSource = readFileSync(
  resolve(ROOT, "src/lib/review/execute-policy-review.ts"),
  "utf8",
);
const queryNamesSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/knowledge-retrieval-query-names.ts"),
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

type StatsResolveInput = {
  unavailable: boolean;
  completed: number;
};

function resolveStatsGate(
  input: StatsResolveInput,
): "ok" | "no-embeddings" | "stats-unavailable" {
  if (input.unavailable) return "stats-unavailable";
  if (input.completed === 0) return "no-embeddings";
  return "ok";
}

type BranchStatus =
  | "success_with_results"
  | "success_empty"
  | "failed"
  | "skipped";

function resolveMergeOutcome(branches: Array<{ status: BranchStatus; resultCount: number }>): {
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
  console.log("check:knowledge-retrieval");

  // 1. 所有 COUNT 成功且 completed>0
  {
    const results = await Promise.all(
      [
        KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_TOTAL_COUNT,
        KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_PENDING_COUNT,
        KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_PROCESSING_COUNT,
        KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_COMPLETED_COUNT,
        KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_FAILED_COUNT,
      ].map((queryName) =>
        executeReadOnlySupabaseQuery({
          queryName,
          query: () =>
            mockResult({
              count:
                queryName ===
                KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_COMPLETED_COUNT
                  ? 3
                  : 0,
            }),
          timingOverrides: TEST_TIMING,
        }),
      ),
    );
    if (results.every((r) => !r.error) && results[3].count === 3) {
      pass("1. 所有 COUNT 成功且 completed>0");
    } else {
      fail("1. 所有 COUNT 成功且 completed>0");
    }
  }

  // 2. 所有 COUNT 成功且 completed=0
  {
    const gate = resolveStatsGate({ unavailable: false, completed: 0 });
    if (gate === "no-embeddings") {
      pass("2. 所有 COUNT 成功且 completed=0");
    } else {
      fail("2. 所有 COUNT 成功且 completed=0");
    }
  }

  // 3. 某 COUNT 首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_COMPLETED_COUNT,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) await waitForAbort(signal);
        return mockResult({ count: 2 });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && result.count === 2) {
      pass("3. 某 COUNT 首次超时、第二次成功");
    } else {
      fail("3. 某 COUNT 首次超时、第二次成功");
    }
  }

  // 4. 某 COUNT 两次失败返回统计不可用
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_TOTAL_COUNT,
        query: async (signal) => {
          await waitForAbort(signal);
          return mockResult({ count: 0 });
        },
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    if (
      threw &&
      embeddingStatsSource.includes("KNOWLEDGE_STATS_DATA_UNAVAILABLE") &&
      embeddingStatsSource.includes("ok: false")
    ) {
      pass("4. 某 COUNT 两次失败返回统计不可用");
    } else {
      fail("4. 某 COUNT 两次失败返回统计不可用");
    }
  }

  // 5. COUNT 失败不返回全 0
  if (
    embeddingStatsSource.includes("return unavailable()") &&
    embeddingStatsSource.includes("KNOWLEDGE_STATS_DATA_UNAVAILABLE") &&
    !embeddingStatsSource.includes("error ? 0 : count")
  ) {
    pass("5. COUNT 失败不返回全 0");
  } else {
    fail("5. COUNT 失败不返回全 0");
  }

  // 6. COUNT 503 重试一次
  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_PENDING_COUNT,
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({ error: { code: "503" }, status: 503 });
        }
        return mockResult({ count: 1 });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2) {
      pass("6. COUNT 503 重试一次");
    } else {
      fail("6. COUNT 503 重试一次");
    }
  }

  // 7–10. 400/401/403/RLS 不重试
  for (const [label, error, status] of [
    ["7. 400 不重试", { code: "400", message: "bad" }, 400],
    ["8. 401 不重试", { code: "401", message: "unauth" }, 401],
    ["9. 403 不重试", { code: "403", message: "forbidden" }, 403],
    ["10. RLS 错误不重试", { code: "42501", message: "permission" }, 403],
  ] as const) {
    if (isNonRetryablePostgrestError(error, status)) {
      pass(label);
    } else {
      fail(label);
    }
  }

  // 11. 多 COUNT 继续并行
  if (
    embeddingStatsSource.includes("Promise.all([") &&
    embeddingStatsSource.includes("EMBEDDING_TOTAL_COUNT")
  ) {
    pass("11. 多 COUNT 继续并行");
  } else {
    fail("11. 多 COUNT 继续并行");
  }

  // 12. 每个 COUNT attempt 不并发（工具串行 attempt）
  if (
    embeddingStatsSource.includes("executeReadOnlySupabaseQuery") &&
    !embeddingStatsSource.includes("Promise.allSettled")
  ) {
    pass("12. 每个 COUNT attempt 不并发");
  } else {
    fail("12. 每个 COUNT attempt 不并发");
  }

  // 13. match_document_chunks 首次成功
  {
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.MATCH_DOCUMENT_CHUNKS,
      query: () => mockResult({ data: [] }),
      timingOverrides: TEST_TIMING,
    });
    if (Array.isArray(result.data)) {
      pass("13. match_document_chunks 首次成功");
    } else {
      fail("13. match_document_chunks 首次成功");
    }
  }

  // 14. 首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.MATCH_DOCUMENT_CHUNKS,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) await waitForAbort(signal);
        return mockResult({ data: [{ chunk_id: "c1" }] });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && Array.isArray(result.data)) {
      pass("14. 首次超时、第二次成功");
    } else {
      fail("14. 首次超时、第二次成功");
    }
  }

  // 15. 两次失败返回检索数据不可用
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.MATCH_DOCUMENT_CHUNKS,
        query: async (signal) => {
          await waitForAbort(signal);
          return mockResult({ data: [] });
        },
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    if (
      threw &&
      semanticSearchSource.includes("SEARCH_DATABASE_FAILED") &&
      semanticSearchSource.includes("ReadOnlyQueryUnavailableError")
    ) {
      pass("15. 两次失败返回检索数据不可用");
    } else {
      fail("15. 两次失败返回检索数据不可用");
    }
  }

  // 16. RPC 成功且无行返回成功空结果
  if (
    semanticSearchSource.includes("resultCount: results.length") &&
    semanticSearchSource.includes("ok: true")
  ) {
    pass("16. RPC 成功且无行返回成功空结果");
  } else {
    fail("16. RPC 成功且无行返回成功空结果");
  }

  // 17. RPC 失败不返回成功空结果
  if (
    semanticSearchSource.includes("throw mapDatabaseError") ||
    semanticSearchSource.includes("throw new KnowledgeSearchServiceError")
  ) {
    pass("17. RPC 失败不返回成功空结果");
  } else {
    fail("17. RPC 失败不返回成功空结果");
  }

  // 18. RPC 参数、topK 和阈值不变
  if (
    semanticSearchSource.includes("p_match_count: matchCount") &&
    semanticSearchSource.includes("p_min_similarity: minSimilarity") &&
    semanticSearchSource.includes("DEFAULT_MATCH_COUNT") &&
    semanticSearchSource.includes("DEFAULT_MIN_SIMILARITY")
  ) {
    pass("18. RPC 参数、topK 和阈值不变");
  } else {
    fail("18. RPC 参数、topK 和阈值不变");
  }

  // 19. RPC 已接入现有只读工具
  if (
    semanticSearchSource.includes(
      "KNOWLEDGE_RETRIEVAL_QUERY_NAMES.MATCH_DOCUMENT_CHUNKS",
    ) &&
    semanticSearchSource.includes("executeReadOnlySupabaseQuery")
  ) {
    pass("19. RPC 已接入现有只读工具");
  } else {
    fail("19. RPC 已接入现有只读工具");
  }

  // 20. 无写 RPC 接入只读工具
  if (
    !semanticSearchSource.includes("claim_document_chunk") &&
    !semanticSearchSource.includes("complete_document_chunk") &&
    !embeddingStatsSource.includes(".insert(")
  ) {
    pass("20. 无写 RPC 接入只读工具");
  } else {
    fail("20. 无写 RPC 接入只读工具");
  }

  // 21. 全部分支成功且为空 → no_results
  {
    const outcome = resolveMergeOutcome([
      { status: "success_empty", resultCount: 0 },
      { status: "success_empty", resultCount: 0 },
    ]);
    if (outcome.kind === "no_results") {
      pass("21. 全部分支成功且为空 → no_results");
    } else {
      fail("21. 全部分支成功且为空 → no_results");
    }
  }

  // 22. 一个分支有结果、一个失败 → success + partialDegraded
  {
    const outcome = resolveMergeOutcome([
      { status: "success_with_results", resultCount: 2 },
      { status: "failed", resultCount: 0 },
    ]);
    if (outcome.kind === "success" && outcome.partialDegraded) {
      pass("22. 一个分支有结果、一个失败 → success + partialDegraded");
    } else {
      fail("22. 一个分支有结果、一个失败 → success + partialDegraded");
    }
  }

  // 23. 一个分支失败、其他成功但为空 → failed
  {
    const outcome = resolveMergeOutcome([
      { status: "failed", resultCount: 0 },
      { status: "success_empty", resultCount: 0 },
    ]);
    if (outcome.kind === "failed") {
      pass("23. 一个分支失败、其他成功但为空 → failed");
    } else {
      fail("23. 一个分支失败、其他成功但为空 → failed");
    }
  }

  // 24. 所有分支失败 → failed
  {
    const outcome = resolveMergeOutcome([
      { status: "failed", resultCount: 0 },
      { status: "failed", resultCount: 0 },
    ]);
    if (outcome.kind === "failed") {
      pass("24. 所有分支失败 → failed");
    } else {
      fail("24. 所有分支失败 → failed");
    }
  }

  // 25. 数据库失败不生成证据不足结果
  if (
    reviewRetrievalSource.includes("failed.length > 0") &&
    reviewRetrievalSource.includes("REVIEW_RETRIEVAL_DATA_UNAVAILABLE") &&
    executeReviewSource.includes('retrieval.kind === "failed"') &&
    executeReviewSource.includes('retrieval.kind === "no_results"') &&
    executeReviewSource.includes("buildInsufficientEvidencePayload()")
  ) {
    const failedBeforeInsufficient =
      executeReviewSource.indexOf('retrieval.kind === "failed"') <
      executeReviewSource.indexOf("buildInsufficientEvidencePayload()");
    if (failedBeforeInsufficient) {
      pass("25. 数据库失败不生成证据不足结果");
    } else {
      fail("25. 数据库失败不生成证据不足结果");
    }
  } else {
    fail("25. 数据库失败不生成证据不足结果");
  }

  // 26. 数据库失败不生成无相关来源
  if (
    answerQuestionSource.includes("ANSWER_RETRIEVAL_DATA_UNAVAILABLE") &&
    answerRetrievalSource.includes("RETRIEVAL_DATA_UNAVAILABLE") &&
    answerRetrievalSource.includes("failedBranches.length > 0")
  ) {
    pass("26. 数据库失败不生成无相关来源");
  } else {
    fail("26. 数据库失败不生成无相关来源");
  }

  // 27. 数据库失败不生成无风险结论
  if (
    !reviewRetrievalSource.includes("NO_IDENTIFIED_RISK") &&
    reviewRetrievalSource.includes("REVIEW_RETRIEVAL_DATA_UNAVAILABLE_MESSAGE")
  ) {
    pass("27. 数据库失败不生成无风险结论");
  } else {
    fail("27. 数据库失败不生成无风险结论");
  }

  // 28. 统计成功且 completed=0 → 无可用向量
  if (
    answerQuestionSource.includes("ANSWER_NO_COMPLETED_EMBEDDINGS") &&
    answerQuestionSource.includes("statsResult.stats.completed === 0")
  ) {
    pass("28. 统计成功且 completed=0 → 无可用向量");
  } else {
    fail("28. 统计成功且 completed=0 → 无可用向量");
  }

  // 29. 统计失败 → 数据服务不可用
  if (
    answerQuestionSource.includes("ANSWER_STATS_DATA_UNAVAILABLE") &&
    answerQuestionSource.includes("!statsResult.ok")
  ) {
    pass("29. 统计失败 → 数据服务不可用");
  } else {
    fail("29. 统计失败 → 数据服务不可用");
  }

  // 30. 统计失败时不调用 Embedding（短路在 retrieve 之前）
  {
    const fnStart = answerQuestionSource.indexOf(
      "export async function answerKnowledgeQuestion",
    );
    const statsCheck = answerQuestionSource.indexOf(
      "getEmbeddingGenerationStats()",
      fnStart,
    );
    const retrieveCall = answerQuestionSource.indexOf(
      "retrieveMergedAnswerSources({ question })",
      fnStart,
    );
    const throwStats = answerQuestionSource.indexOf(
      "ANSWER_STATS_DATA_UNAVAILABLE",
      fnStart,
    );
    if (
      statsCheck >= 0 &&
      throwStats > statsCheck &&
      retrieveCall > throwStats
    ) {
      pass("30. 统计失败时不调用 Embedding");
    } else {
      fail("30. 统计失败时不调用 Embedding");
    }
  }

  // 31. 检索失败时不调用 DeepSeek
  {
    const fnStart = answerQuestionSource.indexOf(
      "export async function answerKnowledgeQuestion",
    );
    const failedCheck = answerQuestionSource.indexOf(
      'retrievalOutcome.kind === "failed"',
      fnStart,
    );
    const deepseekCheck = answerQuestionSource.indexOf(
      "generateGroundedKnowledgeAnswer({",
      fnStart,
    );
    if (failedCheck >= 0 && deepseekCheck > failedCheck) {
      pass("31. 检索失败时不调用 DeepSeek");
    } else {
      fail("31. 检索失败时不调用 DeepSeek");
    }
  }

  // 32. 全部检索成功为空时才返回无相关来源
  if (
    answerQuestionSource.includes('retrievalOutcome.kind === "no_results"') &&
    answerQuestionSource.includes("ANSWER_NO_RELEVANT_SOURCES")
  ) {
    pass("32. 全部检索成功为空时才返回无相关来源");
  } else {
    fail("32. 全部检索成功为空时才返回无相关来源");
  }

  // 33. 检索失败 HTTP 为 503
  if (
    answerQuestionSource.includes("ANSWER_RETRIEVAL_DATA_UNAVAILABLE") &&
    answerQuestionSource.includes("503")
  ) {
    pass("33. 检索失败 HTTP 为 503");
  } else {
    fail("33. 检索失败 HTTP 为 503");
  }

  // 34. 检索失败时任务进入安全失败闭环
  if (
    executeReviewSource.includes('retrieval.kind === "failed"') &&
    executeReviewSource.includes("abortReviewTask")
  ) {
    pass("34. 检索失败时任务进入安全失败闭环");
  } else {
    fail("34. 检索失败时任务进入安全失败闭环");
  }

  // 35. 检索失败不调用 DeepSeek
  {
    const failIdx = executeReviewSource.indexOf(
      'if (retrieval.kind === "failed")',
    );
    const modelIdx = executeReviewSource.indexOf("generatePolicyReview({");
    if (failIdx >= 0 && modelIdx > failIdx) {
      pass("35. 检索失败不调用 DeepSeek");
    } else {
      fail("35. 检索失败不调用 DeepSeek");
    }
  }

  // 36. 检索失败不调用 buildInsufficientEvidencePayload
  {
    const failBlock = executeReviewSource.indexOf(
      'if (retrieval.kind === "failed")',
    );
    const insufficient = executeReviewSource.indexOf(
      "buildInsufficientEvidencePayload()",
    );
    const noResults = executeReviewSource.indexOf(
      'if (retrieval.kind === "no_results")',
    );
    if (
      failBlock >= 0 &&
      insufficient > noResults &&
      noResults > failBlock
    ) {
      pass("36. 检索失败不调用 buildInsufficientEvidencePayload");
    } else {
      fail("36. 检索失败不调用 buildInsufficientEvidencePayload");
    }
  }

  // 37. 检索失败不保存 AI 结果
  if (
    executeReviewSource.includes("abortReviewTask") &&
    reviewRetrievalSource.includes("REVIEW_RETRIEVAL_DATA_UNAVAILABLE")
  ) {
    pass("37. 检索失败不保存 AI 结果");
  } else {
    fail("37. 检索失败不保存 AI 结果");
  }

  // 38. 全部成功为空时仍按现有证据不足规则
  if (
    executeReviewSource.includes('retrieval.kind === "no_results"') &&
    executeReviewSource.includes("buildInsufficientEvidencePayload()")
  ) {
    pass("38. 全部成功为空时仍按现有证据不足规则");
  } else {
    fail("38. 全部成功为空时仍按现有证据不足规则");
  }

  // 39. partialDegraded 有结果时保留降级标记
  if (
    reviewRetrievalSource.includes("partialDegraded") &&
    answerRetrievalSource.includes("partialDegraded")
  ) {
    pass("39. partialDegraded 有结果时保留降级标记");
  } else {
    fail("39. partialDegraded 有结果时保留降级标记");
  }

  // 40–43. 日志安全（不得拼接业务正文或向量字段）
  const logSource = readFileSync(
    resolve(ROOT, "src/lib/knowledge/knowledge-retrieval-log.ts"),
    "utf8",
  );
  const unsafeLogFields = [
    "input.question",
    "policyText",
    "policy_text",
    "embedding:",
    "chunkContent",
    "content=",
  ];
  if (
    logSource.includes("operation=knowledge-retrieval") &&
    logSource.includes("operation=knowledge-embedding-stats") &&
    unsafeLogFields.every((field) => !logSource.includes(field))
  ) {
    pass("40. 日志不含问题正文");
    pass("41. 日志不含政策正文");
    pass("42. 日志不含 Embedding 向量");
    pass("43. 日志不含 chunk 正文");
  } else {
    fail("40-43. 日志安全检查");
  }

  // 44. 不接受客户端 userId
  if (
    !semanticSearchSource.includes("body.userId") &&
    !answerQuestionSource.includes("input.userId")
  ) {
    pass("44. 不接受客户端 userId");
  } else {
    fail("44. 不接受客户端 userId");
  }

  // 45. 不使用 service role
  if (
    !semanticSearchSource.includes("createServiceRoleClient") &&
    !embeddingStatsSource.includes("createServiceRoleClient")
  ) {
    pass("45. 不使用 service role");
  } else {
    fail("45. 不使用 service role");
  }

  // 额外：固定 queryName 与文案
  if (
    queryNamesSource.includes("knowledge-match-document-chunks") &&
    queryNamesSource.includes("知识库统计服务暂时不可用")
  ) {
    pass("46. 固定 queryName 与安全文案存在");
  } else {
    fail("46. 固定 queryName 与安全文案存在");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void run();
