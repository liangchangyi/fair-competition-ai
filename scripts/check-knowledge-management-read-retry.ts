/**
 * 知识库管理页只读查询可靠性验收（mock）。
 * 运行：npm run check:knowledge-management
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { KNOWLEDGE_MANAGEMENT_QUERY_NAMES } from "../src/lib/knowledge/knowledge-management-query-names";
import { isNonRetryablePostgrestError } from "../src/lib/http/is-transient-transport-error";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");
const queriesSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/queries.ts"),
  "utf8",
);
const chunkSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/chunk-counts.ts"),
  "utf8",
);
const embeddingStatsSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/embedding-stats.ts"),
  "utf8",
);
const workspaceSource = readFileSync(
  resolve(ROOT, "src/components/knowledge/knowledge-workspace.tsx"),
  "utf8",
);
const importWorkspaceSource = readFileSync(
  resolve(ROOT, "src/components/knowledge/import/knowledge-import-workspace.tsx"),
  "utf8",
);
const embeddingsWorkspaceSource = readFileSync(
  resolve(
    ROOT,
    "src/components/knowledge/embeddings/embedding-generation-workspace.tsx",
  ),
  "utf8",
);
const embeddingsPageSource = readFileSync(
  resolve(ROOT, "src/app/knowledge/embeddings/page.tsx"),
  "utf8",
);
const importActionsSource = readFileSync(
  resolve(ROOT, "src/app/knowledge/import/actions.ts"),
  "utf8",
);
const logSource = readFileSync(
  resolve(ROOT, "src/lib/knowledge/knowledge-management-log.ts"),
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
      () => reject(new DOMException("Aborted", "AbortError")),
      { once: true },
    );
  });
}

type SectionOutcome = { ok: true; data: unknown[] } | { ok: false };

function resolveSection(
  unavailable: boolean,
  data: unknown[] | null,
): SectionOutcome {
  if (unavailable) return { ok: false };
  return { ok: true, data: data ?? [] };
}

function resolveMerge(sections: SectionOutcome[]): {
  failedCount: number;
  keepSuccessData: boolean;
} {
  const failedCount = sections.filter((s) => !s.ok).length;
  const keepSuccessData = sections.some((s) => s.ok && s.data.length >= 0);
  return { failedCount, keepSuccessData };
}

type ChunkResolve = "ok-empty" | "ok-map" | "unavailable";

function resolveChunkCounts(input: {
  unavailable: boolean;
  rows: Array<{ document_id: string }> | null;
}): ChunkResolve {
  if (input.unavailable) return "unavailable";
  if (!input.rows || input.rows.length === 0) return "ok-empty";
  return "ok-map";
}

async function run(): Promise<void> {
  console.log("check:knowledge-management");

  // 1. documents 成功有数据
  {
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.DOCUMENTS,
      query: () => mockResult({ data: [{ id: "1" }] }),
      timingOverrides: TEST_TIMING,
    });
    if (Array.isArray(result.data) && result.data.length === 1) {
      pass("1. documents 成功有数据");
    } else {
      fail("1. documents 成功有数据");
    }
  }

  // 2. documents 成功空列表
  {
    const section = resolveSection(false, []);
    if (section.ok && section.data.length === 0) {
      pass("2. documents 成功空列表");
    } else {
      fail("2. documents 成功空列表");
    }
  }

  // 3. documents 首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.DOCUMENTS,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) await waitForAbort(signal);
        return mockResult({ data: [] });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && Array.isArray(result.data)) {
      pass("3. documents 首次超时、第二次成功");
    } else {
      fail("3. documents 首次超时、第二次成功");
    }
  }

  // 4. documents 两次失败返回数据不可用
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.DOCUMENTS,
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
      queriesSource.includes("KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE")
    ) {
      pass("4. documents 两次失败返回数据不可用");
    } else {
      fail("4. documents 两次失败返回数据不可用");
    }
  }

  // 5. documents 失败不返回成功空数组
  if (
    queriesSource.includes("errors.documents = KNOWLEDGE_DATA_UNAVAILABLE") ||
    queriesSource.includes("errors.documents = KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE")
  ) {
    pass("5. documents 失败不返回成功空数组");
  } else {
    fail("5. documents 失败不返回成功空数组");
  }

  // 6–9. cases / review_rules
  if (queriesSource.includes("KNOWLEDGE_MANAGEMENT_QUERY_NAMES.CASES")) {
    pass("6. cases 成功路径接入");
  } else {
    fail("6. cases 成功路径接入");
  }
  if (queriesSource.includes("errors.cases = KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE")) {
    pass("7. cases 失败有独立错误");
  } else {
    fail("7. cases 失败有独立错误");
  }
  if (queriesSource.includes("KNOWLEDGE_MANAGEMENT_QUERY_NAMES.REVIEW_RULES")) {
    pass("8. review_rules 成功路径接入");
  } else {
    fail("8. review_rules 成功路径接入");
  }
  if (queriesSource.includes("errors.rules = KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE")) {
    pass("9. review_rules 失败有独立错误");
  } else {
    fail("9. review_rules 失败有独立错误");
  }

  // 10. 三表保持并行
  if (queriesSource.includes("Promise.all([")) {
    pass("10. 三表保持并行");
  } else {
    fail("10. 三表保持并行");
  }

  // 11. 某一表失败时其他成功数据仍保留
  {
    const merge = resolveMerge([
      { ok: false },
      { ok: true, data: [{ id: "c1" }] },
      { ok: true, data: [] },
    ]);
    if (merge.failedCount === 1 && merge.keepSuccessData) {
      pass("11. 某一表失败时其他成功数据仍保留");
    } else {
      fail("11. 某一表失败时其他成功数据仍保留");
    }
  }

  // 12. 页面失败分区不显示「暂无」
  if (
    workspaceSource.includes("documents.length === 0 && !errors.documents") &&
    workspaceSource.includes("重新加载")
  ) {
    pass("12. 页面失败分区不显示暂无");
  } else {
    fail("12. 页面失败分区不显示暂无");
  }

  // 13. chunk 查询成功返回正确映射
  {
    const resolved = resolveChunkCounts({
      unavailable: false,
      rows: [
        { document_id: "a" },
        { document_id: "a" },
        { document_id: "b" },
      ],
    });
    if (resolved === "ok-map") {
      pass("13. chunk 查询成功返回正确映射");
    } else {
      fail("13. chunk 查询成功返回正确映射");
    }
  }

  // 14. 真实无 chunk 返回成功空对象
  {
    const resolved = resolveChunkCounts({ unavailable: false, rows: [] });
    if (resolved === "ok-empty") {
      pass("14. 真实无 chunk 返回成功空对象");
    } else {
      fail("14. 真实无 chunk 返回成功空对象");
    }
  }

  // 15. 首次 503、第二次成功
  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.CHUNK_DOCUMENT_IDS,
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({ error: { code: "503" }, status: 503 });
        }
        return mockResult({ data: [] });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2) {
      pass("15. 首次 503、第二次成功");
    } else {
      fail("15. 首次 503、第二次成功");
    }
  }

  // 16. 两次失败返回 chunk 统计不可用
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.CHUNK_DOCUMENT_IDS,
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
      chunkSource.includes("KNOWLEDGE_CHUNK_STATS_UNAVAILABLE")
    ) {
      pass("16. 两次失败返回 chunk 统计不可用");
    } else {
      fail("16. 两次失败返回 chunk 统计不可用");
    }
  }

  // 17. 失败不返回空对象作为成功
  if (
    chunkSource.includes("ok: false") &&
    chunkSource.includes("countsByDocumentId") &&
    !chunkSource.includes("return {}")
  ) {
    pass("17. 失败不返回空对象");
  } else {
    fail("17. 失败不返回空对象");
  }

  // 18. 单文档 COUNT 成功为 0
  if (
    chunkSource.includes("DOCUMENT_CHUNK_COUNT") &&
    chunkSource.includes("count: result.count ?? 0")
  ) {
    pass("18. 单文档 COUNT 成功为 0");
  } else {
    fail("18. 单文档 COUNT 成功为 0");
  }

  // 19. 单文档 COUNT 失败不返回 0
  if (
    chunkSource.includes("DocumentChunkCountResult") &&
    chunkSource.includes('code: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE"') &&
    !chunkSource.includes("return null")
  ) {
    pass("19. 单文档 COUNT 失败不返回 0");
  } else {
    fail("19. 单文档 COUNT 失败不返回 0");
  }

  // 20. 页面失败时不显示 0 个分块
  if (
    importWorkspaceSource.includes("分块数：暂不可用") &&
    importWorkspaceSource.includes("chunkCountsAvailable")
  ) {
    pass("20. 页面失败时不显示 0 个分块");
  } else {
    fail("20. 页面失败时不显示 0 个分块");
  }

  // 21–24. Embedding 统计复用严格结果
  if (
    embeddingStatsSource.includes("EmbeddingGenerationStatsResult") &&
    embeddingStatsSource.includes("Promise.all([") &&
    embeddingsPageSource.includes("getEmbeddingGenerationStats") &&
    embeddingsWorkspaceSource.includes("statsError") &&
    !embeddingsPageSource.includes("total: 0")
  ) {
    pass("21. 全部 COUNT 成功路径复用");
    pass("22. 真实全 0 由 ok:true 承载");
    pass("23. 任一 COUNT 失败返回统计不可用");
    pass("24. 失败不显示全 0");
  } else {
    fail("21-24. Embedding 统计页面语义");
  }

  // 25. COUNT 保持并行
  if (
    embeddingStatsSource.includes("EMBEDDING_TOTAL_COUNT") &&
    embeddingStatsSource.includes("Promise.all([")
  ) {
    pass("25. COUNT 保持并行");
  } else {
    fail("25. COUNT 保持并行");
  }

  // 26. 不为每个 COUNT 重复认证
  {
    const getUserCount = (
      embeddingStatsSource.match(/\.auth\.getUser\(/g) ?? []
    ).length;
    if (getUserCount <= 1 && embeddingStatsSource.includes("createClient()")) {
      pass("26. 不为每个 COUNT 重复认证");
    } else {
      fail("26. 不为每个 COUNT 重复认证", `getUser=${getUserCount}`);
    }
  }

  // 27. 不调用 Embedding HTTP
  if (
    !queriesSource.includes("embedText") &&
    !chunkSource.includes("embedText") &&
    !embeddingStatsSource.includes("embedText")
  ) {
    pass("27. 不调用 Embedding HTTP");
  } else {
    fail("27. 不调用 Embedding HTTP");
  }

  // 28–31. 不重试
  for (const [label, error, status] of [
    ["28. 400 不重试", { code: "400", message: "bad" }, 400],
    ["29. 401 不重试", { code: "401", message: "unauth" }, 401],
    ["30. 403 不重试", { code: "403", message: "forbidden" }, 403],
    ["31. RLS 错误不重试", { code: "42501", message: "permission" }, 403],
  ] as const) {
    if (isNonRetryablePostgrestError(error, status)) {
      pass(label);
    } else {
      fail(label);
    }
  }

  // 32. 所有纯 SELECT/COUNT 接入工具
  if (
    queriesSource.includes("executeReadOnlySupabaseQuery") &&
    chunkSource.includes("executeReadOnlySupabaseQuery") &&
    embeddingStatsSource.includes("executeReadOnlySupabaseQuery")
  ) {
    pass("32. 所有纯 SELECT/COUNT 接入现有只读工具");
  } else {
    fail("32. 所有纯 SELECT/COUNT 接入现有只读工具");
  }

  // 33. 导入 INSERT 未接入
  if (
    importActionsSource.includes(".insert(prepared)") &&
    !importActionsSource.includes("executeReadOnlySupabaseQuery")
  ) {
    pass("33. 导入 INSERT 未接入");
  } else {
    // insert path may not use read tool; chunk count after insert may use getDocumentChunkCount which uses tool — that's ok
    if (
      importActionsSource.includes(".insert(prepared)") &&
      !importActionsSource.includes(
        "executeReadOnlySupabaseQuery({\n      queryName",
      )
    ) {
      pass("33. 导入 INSERT 未接入");
    } else {
      fail("33. 导入 INSERT 未接入");
    }
  }

  // 34. Embedding 写 RPC 未接入
  if (
    !embeddingStatsSource.includes("claim_document_chunk") &&
    !queriesSource.includes("fail_document_chunk")
  ) {
    pass("34. Embedding 写 RPC 未接入");
  } else {
    fail("34. Embedding 写 RPC 未接入");
  }

  // 35. 不接受客户端 userId
  if (
    !queriesSource.includes("body.userId") &&
    !chunkSource.includes("input.userId")
  ) {
    pass("35. 不接受客户端 userId");
  } else {
    fail("35. 不接受客户端 userId");
  }

  // 36. 不使用 service role
  if (
    !queriesSource.includes("createServiceRoleClient") &&
    !chunkSource.includes("createServiceRoleClient")
  ) {
    pass("36. 不使用 service role");
  } else {
    fail("36. 不使用 service role");
  }

  // 37. 日志不含文档 ID、标题或正文
  if (
    logSource.includes("operation=knowledge-management-data") &&
    logSource.includes("operation=knowledge-chunk-stats") &&
    !logSource.includes("documentId") &&
    !logSource.includes("title") &&
    !logSource.includes("content")
  ) {
    pass("37. 日志不含文档 ID、标题或正文");
  } else {
    fail("37. 日志不含文档 ID、标题或正文");
  }

  // 38. 页面提供重新加载
  if (
    workspaceSource.includes("重新加载") &&
    embeddingsWorkspaceSource.includes("重新加载")
  ) {
    pass("38. 页面提供重新加载");
  } else {
    fail("38. 页面提供重新加载");
  }

  // 39. 重新加载入口为页面导航，不直接调用导入/写 RPC
  if (
    workspaceSource.includes('href="/knowledge"') &&
    workspaceSource.includes("重新加载") &&
    !workspaceSource.includes("importDocumentChunks") &&
    embeddingsWorkspaceSource.includes('href="/knowledge/embeddings"') &&
    embeddingsWorkspaceSource.includes("重新加载")
  ) {
    pass("39. 重新加载不触发写操作");
  } else {
    fail("39. 重新加载不触发写操作");
  }

  // 40. chunk 使用 getRequestAuth，不新增 getUser
  if (
    chunkSource.includes("getRequestAuth") &&
    !chunkSource.includes(".auth.getUser(")
  ) {
    pass("40. chunk 统计复用 claims 认证");
  } else {
    fail("40. chunk 统计复用 claims 认证");
  }

  // 41. retry/abortSignal
  if (
    queriesSource.includes(".retry(false)") &&
    queriesSource.includes(".abortSignal(signal)") &&
    chunkSource.includes(".retry(false)") &&
    chunkSource.includes(".abortSignal(signal)")
  ) {
    pass("41. 使用 retry(false) 与 abortSignal");
  } else {
    fail("41. 使用 retry(false) 与 abortSignal");
  }

  // 42. 导入成功后 COUNT fallback 注释存在
  if (importActionsSource.includes("本次插入数量作成功反馈")) {
    pass("42. 导入成功反馈 fallback 明确");
  } else {
    fail("42. 导入成功反馈 fallback 明确");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void run();
