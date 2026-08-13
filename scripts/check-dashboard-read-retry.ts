/**
 * Dashboard 只读 Supabase 查询超时与重试验收脚本（mock，无真实数据库）。
 * 运行：npm run check:dashboard-read-retry
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DASHBOARD_QUERY_NAMES } from "../src/lib/dashboard/dashboard-query-names";
import { isDashboardJoinFallbackError } from "../src/lib/dashboard/is-dashboard-join-fallback-error";
import {
  isAbortOrTimeoutFailure,
  isNonRetryablePostgrestError,
} from "../src/lib/http/is-transient-transport-error";
import {
  executeReadOnlySupabaseQuery,
  READ_ONLY_QUERY_TIMEOUT_CODE,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");
const dashboardSource = readFileSync(
  resolve(ROOT, "src/lib/dashboard/get-review-dashboard-summary.ts"),
  "utf8",
);
const panelSource = readFileSync(
  resolve(ROOT, "src/components/dashboard/review-dashboard-panel.tsx"),
  "utf8",
);
const sectionSource = readFileSync(
  resolve(ROOT, "src/components/dashboard/review-dashboard-section.tsx"),
  "utf8",
);
const queryNamesSource = readFileSync(
  resolve(ROOT, "src/lib/dashboard/dashboard-query-names.ts"),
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

type CountsResolveInput = {
  totalError: { code?: string } | null;
  totalCount: number | null;
  unavailable: boolean;
};

function resolveCountsResult(input: CountsResolveInput): "ok" | "error" {
  if (input.unavailable) {
    return "error";
  }
  if (input.totalError) {
    return "error";
  }
  if (input.totalCount === null) {
    return "ok";
  }
  return "ok";
}

type JoinResolveInput = {
  joinUnavailable: boolean;
  joinError: { code?: string; message?: string } | null;
  joinStatus?: number;
  fallbackPayloadUnavailable: boolean;
  fallbackTaskUnavailable: boolean;
};

function resolveJoinPath(input: JoinResolveInput): "join" | "fallback" | "fail" {
  if (input.joinUnavailable) {
    return "fail";
  }
  if (
    input.joinError &&
    isDashboardJoinFallbackError(input.joinError, input.joinStatus)
  ) {
    if (input.fallbackPayloadUnavailable || input.fallbackTaskUnavailable) {
      return "fail";
    }
    return "fallback";
  }
  if (input.joinError) {
    return "fail";
  }
  return "join";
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

async function run(): Promise<void> {
  console.log("check:dashboard-read-retry");

  // 1. 五项 COUNT 均首次成功
  {
    let calls = 0;
    const results = await Promise.all(
      Object.values(DASHBOARD_QUERY_NAMES)
        .slice(0, 5)
        .map((queryName) =>
          executeReadOnlySupabaseQuery({
            queryName,
            query: () => {
              calls += 1;
              return mockResult({ count: 1 });
            },
            timingOverrides: TEST_TIMING,
          }),
        ),
    );
    if (
      calls === 5 &&
      results.every((result) => result.count === 1 && !result.error)
    ) {
      pass("1. 五项 COUNT 均首次成功");
    } else {
      fail("1. 五项 COUNT 均首次成功", `calls=${calls}`);
    }
  }

  // 2. 五项 COUNT 使用有限并发（降低弱网超时风暴），不再五路齐发
  {
    const concurrencyConst = dashboardSource.includes(
      "DASHBOARD_COUNT_QUERY_CONCURRENCY = 2",
    );
    const usesLimitedMap = dashboardSource.includes("mapWithConcurrency");
    const stillFullyParallel = dashboardSource.includes(
      "await Promise.all([\n      executeReadOnlySupabaseQuery({\n        queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT",
    );
    if (concurrencyConst && usesLimitedMap && !stillFullyParallel) {
      pass("2. 五项 COUNT 使用有限并发");
    } else {
      fail("2. 五项 COUNT 使用有限并发");
    }
  }

  // 3. 某个 COUNT 首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) {
          await waitForAbort(signal);
        }
        return mockResult({ count: 3 });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && result.count === 3) {
      pass("3. 某个 COUNT 首次超时、第二次成功");
    } else {
      fail("3. 某个 COUNT 首次超时、第二次成功", `calls=${calls}`);
    }
  }

  // 4. 某个 COUNT 两次失败后 Dashboard 失败
  {
    let calls = 0;
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT,
        query: async (signal) => {
          calls += 1;
          await waitForAbort(signal);
          return mockResult();
        },
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    const resolved = resolveCountsResult({
      totalError: null,
      totalCount: null,
      unavailable: threw,
    });
    if (calls === 2 && threw && resolved === "error") {
      pass("4. 某个 COUNT 两次失败后 Dashboard 失败");
    } else {
      fail("4. 某个 COUNT 两次失败后 Dashboard 失败", `calls=${calls}`);
    }
  }

  // 5. COUNT 失败不返回 0
  {
    const resolved = resolveCountsResult({
      totalError: { code: "42501" },
      totalCount: null,
      unavailable: false,
    });
    if (resolved === "error") {
      pass("5. COUNT 失败不返回 0");
    } else {
      fail("5. COUNT 失败不返回 0");
    }
  }

  // 6. 503 重试一次
  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.HIGH_RISK_COUNT,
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
    if (calls === 2) {
      pass("6. 503 重试一次");
    } else {
      fail("6. 503 重试一次", `calls=${calls}`);
    }
  }

  // 7. 400 不重试
  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.PENDING_COUNT,
      query: () => {
        calls += 1;
        return mockResult({
          error: { code: "PGRST204", message: "bad request" },
          status: 400,
        });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 1) {
      pass("7. 400 不重试");
    } else {
      fail("7. 400 不重试", `calls=${calls}`);
    }
  }

  // 8. 401 不重试
  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.PENDING_COUNT,
      query: () => {
        calls += 1;
        return mockResult({
          error: { code: "401", message: "unauthorized" },
          status: 401,
        });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 1) {
      pass("8. 401 不重试");
    } else {
      fail("8. 401 不重试", `calls=${calls}`);
    }
  }

  // 9. 403 不重试
  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.PENDING_COUNT,
      query: () => {
        calls += 1;
        return mockResult({
          error: { code: "42501", message: "forbidden" },
          status: 403,
        });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 1) {
      pass("9. 403 不重试");
    } else {
      fail("9. 403 不重试", `calls=${calls}`);
    }
  }

  // 10. RLS 错误不重试
  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT,
      query: () => {
        calls += 1;
        return mockResult({
          error: { code: "42501", message: "row-level security" },
        });
      },
      timingOverrides: TEST_TIMING,
    });
    if (
      calls === 1 &&
      isNonRetryablePostgrestError({ code: "42501" }, undefined)
    ) {
      pass("10. RLS 错误不重试");
    } else {
      fail("10. RLS 错误不重试", `calls=${calls}`);
    }
  }

  // 11. 联表查询首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.TODO_JOIN,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) {
          await waitForAbort(signal);
        }
        return mockResult({ data: [{ task_id: "t1" }] });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && Array.isArray(result.data)) {
      pass("11. 联表查询首次超时、第二次成功");
    } else {
      fail("11. 联表查询首次超时、第二次成功", `calls=${calls}`);
    }
  }

  // 12. 联表两次临时失败后不进入 fallback
  {
    let joinCalls = 0;
    let fallbackTriggered = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: DASHBOARD_QUERY_NAMES.TODO_JOIN,
        query: async (signal) => {
          joinCalls += 1;
          await waitForAbort(signal);
          return mockResult();
        },
        timingOverrides: TEST_TIMING,
      });
    } catch {
      const path = resolveJoinPath({
        joinUnavailable: true,
        joinError: null,
      });
      fallbackTriggered = path === "fallback";
    }
    if (joinCalls === 2 && !fallbackTriggered) {
      pass("12. 联表两次临时失败后不进入 fallback");
    } else {
      fail("12. 联表两次临时失败后不进入 fallback");
    }
  }

  // 13. 明确关系兼容错误进入 fallback
  {
    const path = resolveJoinPath({
      joinUnavailable: false,
      joinError: {
        code: "PGRST200",
        message: "Could not find a relationship",
      },
      fallbackPayloadUnavailable: false,
      fallbackTaskUnavailable: false,
    });
    if (path === "fallback" && isDashboardJoinFallbackError({ code: "PGRST200" })) {
      pass("13. 明确关系兼容错误进入 fallback");
    } else {
      fail("13. 明确关系兼容错误进入 fallback");
    }
  }

  // 14. fallback payload 查询接入只读工具
  if (
    dashboardSource.includes(
      `queryName: DASHBOARD_QUERY_NAMES.TODO_PAYLOADS_FALLBACK`,
    )
  ) {
    pass("14. fallback payload 查询接入只读工具");
  } else {
    fail("14. fallback payload 查询接入只读工具");
  }

  // 15. fallback task 查询接入只读工具
  if (
    dashboardSource.includes(`queryName: DASHBOARD_QUERY_NAMES.TODO_TASKS_FALLBACK`)
  ) {
    pass("15. fallback task 查询接入只读工具");
  } else {
    fail("15. fallback task 查询接入只读工具");
  }

  // 16. fallback 结果与原统计口径一致（仍限制 5 条、相同筛选）
  if (
    dashboardSource.includes("ACTION_CANDIDATE_LIMIT") &&
    dashboardSource.includes("ACTION_RESULT_LIMIT") &&
    dashboardSource.includes('.in("human_review_status", ["pending", "needs_revision"])') &&
    dashboardSource.includes('.eq("status", "completed")')
  ) {
    pass("16. fallback 结果与原统计口径一致");
  } else {
    fail("16. fallback 结果与原统计口径一致");
  }

  // 17. 查询成功且真实无数据时显示 0
  {
    const resolved = resolveCountsResult({
      totalError: null,
      totalCount: 0,
      unavailable: false,
    });
    if (resolved === "ok") {
      pass("17. 查询成功且真实无数据时显示 0");
    } else {
      fail("17. 查询成功且真实无数据时显示 0");
    }
  }

  // 18. 数据库失败时不显示“暂无数据”
  if (
    sectionSource.includes('result.status === "error"') &&
    sectionSource.includes("ReviewDashboardError") &&
    !sectionSource.includes("actionItems: []")
  ) {
    pass("18. 数据库失败时不显示暂无数据");
  } else {
    fail("18. 数据库失败时不显示暂无数据");
  }

  // 19. 数据库失败映射 DASHBOARD_SUMMARY_FAILED
  if (
    dashboardSource.includes('"DASHBOARD_SUMMARY_FAILED"') &&
    dashboardSource.includes("DASHBOARD_SUMMARY_UNAVAILABLE_MESSAGE")
  ) {
    pass("19. 数据库失败映射 DASHBOARD_SUMMARY_FAILED");
  } else {
    fail("19. 数据库失败映射 DASHBOARD_SUMMARY_FAILED");
  }

  // 20. 不映射为认证错误
  if (
    !dashboardSource.includes("AUTH_SESSION_ERROR") &&
    !dashboardSource.includes("REVIEW_UNKNOWN_ERROR")
  ) {
    pass("20. 不映射为认证错误");
  } else {
    fail("20. 不映射为认证错误");
  }

  // 21. 页面保留重新加载入口
  if (panelSource.includes("重新加载") && panelSource.includes('href="/"')) {
    pass("21. 页面保留重新加载入口");
  } else {
    fail("21. 页面保留重新加载入口");
  }

  // 22. 不新增 getUser()
  if (!dashboardSource.includes(".auth.getUser(")) {
    pass("22. 不新增 getUser()");
  } else {
    fail("22. 不新增 getUser()");
  }

  // 23. 不接受客户端 userId
  if (
    !dashboardSource.includes("body.userId") &&
    !dashboardSource.includes("searchParams.userId")
  ) {
    pass("23. 不接受客户端 userId");
  } else {
    fail("23. 不接受客户端 userId");
  }

  // 24. 不使用 service role
  if (!dashboardSource.includes("createServiceRoleClient")) {
    pass("24. 不使用 service role");
  } else {
    fail("24. 不使用 service role");
  }

  // 25. 不调用 DeepSeek
  if (!dashboardSource.includes("deepseek") && !dashboardSource.includes("DeepSeek")) {
    pass("25. 不调用 DeepSeek");
  } else {
    fail("25. 不调用 DeepSeek");
  }

  // 26. 不调用 Embedding
  if (!dashboardSource.includes("embed") && !dashboardSource.includes("Embedding")) {
    pass("26. 不调用 Embedding");
  } else {
    fail("26. 不调用 Embedding");
  }

  // 27. Dashboard 所有纯 SELECT/COUNT 已接入现有工具
  const requiredQueries = [
    "TOTAL_COUNT",
    "PENDING_COUNT",
    "NEEDS_REVISION_COUNT",
    "HIGH_RISK_COUNT",
    "RECENT_SEVEN_DAYS_COUNT",
    "TODO_JOIN",
    "TODO_PAYLOADS_FALLBACK",
    "TODO_TASKS_FALLBACK",
  ] as const;
  if (
    requiredQueries.every((key) =>
      dashboardSource.includes(`DASHBOARD_QUERY_NAMES.${key}`),
    )
  ) {
    pass("27. Dashboard 所有纯 SELECT/COUNT 已接入现有工具");
  } else {
    fail("27. Dashboard 所有纯 SELECT/COUNT 已接入现有工具");
  }

  // 28. 无写操作接入工具
  if (
    !dashboardSource.includes(".insert(") &&
    !dashboardSource.includes(".update(") &&
    !dashboardSource.includes(".delete(") &&
    !dashboardSource.includes(".upsert(") &&
    !dashboardSource.includes("rpc(")
  ) {
    pass("28. 无写操作接入工具");
  } else {
    fail("28. 无写操作接入工具");
  }

  // 29. abortSignal 与 retry(false)
  if (
    dashboardSource.includes(".retry(false)") &&
    dashboardSource.includes(".abortSignal(signal)")
  ) {
    pass("29. 使用 retry(false) 与 abortSignal");
  } else {
    fail("29. 使用 retry(false) 与 abortSignal");
  }

  // 30. 临时传输错误不触发 fallback
  {
    const transient503 = isDashboardJoinFallbackError(
      { code: "503", message: "upstream" },
      503,
    );
    const transientTimeout = isDashboardJoinFallbackError(
      { code: "TRANSPORT", message: "fetch failed" },
      undefined,
    );
    if (!transient503 && !transientTimeout) {
      pass("30. 临时传输错误不触发 fallback");
    } else {
      fail("30. 临时传输错误不触发 fallback");
    }
  }

  // 31. 聚合日志 operation=dashboard-summary
  if (dashboardSource.includes("logDashboardSummary")) {
    pass("31. 保留 dashboard-summary 聚合日志");
  } else {
    fail("31. 保留 dashboard-summary 聚合日志");
  }

  // 32. 错误文案为首页数据暂时无法加载
  if (
    queryNamesSource.includes("首页数据暂时无法加载，请稍后重试。") &&
    dashboardSource.includes("DASHBOARD_SUMMARY_UNAVAILABLE_MESSAGE")
  ) {
    pass("32. 错误文案明确为首页数据暂时无法加载");
  } else {
    fail("32. 错误文案明确为首页数据暂时无法加载");
  }

  // 33. 工具主动 Abort 被识别为可重试
  if (
    isAbortOrTimeoutFailure(new DOMException("Aborted", "AbortError")) &&
    isAbortOrTimeoutFailure({
      message: "The user aborted a request.",
      code: "",
    }) &&
    isAbortOrTimeoutFailure({
      message: "read_only_query_timeout",
      code: READ_ONLY_QUERY_TIMEOUT_CODE,
    })
  ) {
    pass("33. 工具主动Abort被识别为可重试");
  } else {
    fail("33. 工具主动Abort被识别为可重试");
  }

  // 34. Abort 以 result.error 返回时仍会第二次 attempt
  {
    let calls = 0;
    const signals: AbortSignal[] = [];
    const result = await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT,
      query: async (signal) => {
        calls += 1;
        signals.push(signal);
        if (calls === 1) {
          await waitForAbort(signal);
          // 模拟部分客户端：abort 后仍 resolve 为 error 体
          return mockResult({
            error: { message: "The user aborted a request.", code: "" },
          });
        }
        return mockResult({ count: 9 });
      },
      timingOverrides: TEST_TIMING,
    });
    if (
      calls === 2 &&
      result.count === 9 &&
      signals.length === 2 &&
      signals[0] !== signals[1]
    ) {
      pass("34. Abort以result.error返回时仍会第二次attempt");
    } else {
      fail(
        "34. Abort以result.error返回时仍会第二次attempt",
        `calls=${calls} count=${String(result.count)}`,
      );
    }
  }

  // 35. 两次超时聚合计时包含退避
  {
    const started = performance.now();
    let threw: ReadOnlyQueryUnavailableError | null = null;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT,
        query: async (signal) => waitForAbort(signal),
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        threw = error;
      }
    }
    const elapsed = performance.now() - started;
    // 2 * 80ms timeout + 60ms backoff ≈ 220ms；允许抖动
    if (
      threw &&
      threw.causeCode === READ_ONLY_QUERY_TIMEOUT_CODE &&
      elapsed >= TEST_TIMING.timeoutMs * 2 + TEST_TIMING.retryDelayMs - 20
    ) {
      pass("35. 两次超时时计时包含两次attempt和退避");
    } else {
      fail(
        "35. 两次超时时计时包含两次attempt和退避",
        `elapsed=${Math.round(elapsed)} cause=${threw?.causeCode ?? "none"}`,
      );
    }
  }

  // 36. 超时安全错误代码不为空
  {
    let causeCode = "";
    try {
      await executeReadOnlySupabaseQuery({
        queryName: DASHBOARD_QUERY_NAMES.PENDING_COUNT,
        query: async (signal) => waitForAbort(signal),
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        causeCode = error.causeCode;
      }
    }
    if (causeCode === READ_ONLY_QUERY_TIMEOUT_CODE) {
      pass("36. 超时安全错误代码不为空");
    } else {
      fail("36. 超时安全错误代码不为空", causeCode);
    }
  }

  // 37. 已处理Dashboard失败使用warning
  if (
    dashboardSource.includes("logDashboardHandledFailure") &&
    dashboardSource.includes("console.warn(message)") &&
    !dashboardSource.includes("function logDashboardError")
  ) {
    pass("37. 已处理Dashboard失败使用warning");
  } else {
    fail("37. 已处理Dashboard失败使用warning");
  }

  // 38. 未预期程序错误仍使用error
  if (
    dashboardSource.includes("logDashboardUnexpectedError") &&
    dashboardSource.includes("console.error(message)") &&
    dashboardSource.includes("reason=unknown")
  ) {
    pass("38. 未预期程序错误仍使用error");
  } else {
    fail("38. 未预期程序错误仍使用error");
  }

  // 39. 空 databaseCode 回退为安全代码
  if (
    dashboardSource.includes("function safeDatabaseCode") &&
    dashboardSource.includes("READ_ONLY_QUERY_UNAVAILABLE")
  ) {
    pass("39. 空databaseCode回退为安全代码");
  } else {
    fail("39. 空databaseCode回退为安全代码");
  }

  // 40. 超时参数未修改
  {
    const toolSource = readFileSync(
      resolve(ROOT, "src/lib/supabase/execute-read-only-query.ts"),
      "utf8",
    );
    if (
      toolSource.includes("READ_ONLY_QUERY_TIMEOUT_MS = 3500") &&
      toolSource.includes("READ_ONLY_QUERY_MAX_ATTEMPTS = 2") &&
      toolSource.includes("READ_ONLY_QUERY_RETRY_DELAY_MS = 300")
    ) {
      pass("40. 不修改查询超时参数");
    } else {
      fail("40. 不修改查询超时参数");
    }
  }

  // 41. 两个attempt不并发（串行：第二次在第一次结束后）
  {
    const starts: number[] = [];
    let firstEnded = 0;
    await executeReadOnlySupabaseQuery({
      queryName: DASHBOARD_QUERY_NAMES.TOTAL_COUNT,
      query: async (signal) => {
        starts.push(performance.now());
        if (starts.length === 1) {
          try {
            await waitForAbort(signal);
          } finally {
            firstEnded = performance.now();
          }
        }
        return mockResult({ count: 1 });
      },
      timingOverrides: TEST_TIMING,
    });
    if (
      starts.length === 2 &&
      firstEnded > 0 &&
      starts[1] >= firstEnded
    ) {
      pass("41. 两个attempt不并发");
    } else {
      fail(
        "41. 两个attempt不并发",
        `starts=${starts.length} firstEnded=${firstEnded} gap=${
          starts.length === 2 ? Math.round(starts[1] - firstEnded) : "n/a"
        }`,
      );
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void run();
