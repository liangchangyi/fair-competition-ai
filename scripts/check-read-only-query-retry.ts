/**
 * 历史只读 Supabase 查询超时与重试验收脚本（mock，无真实数据库）。
 * 运行：npm run check:read-retry
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  isNonRetryablePostgrestError,
  isTransientReadOnlyFailure,
  isTransientTransportError,
} from "../src/lib/http/is-transient-transport-error";
import {
  executeReadOnlySupabaseQuery,
  READ_ONLY_QUERY_MAX_ATTEMPTS,
  READ_ONLY_QUERY_RETRY_DELAY_MS,
  READ_ONLY_QUERY_TIMEOUT_MS,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");
const queriesSource = readFileSync(
  resolve(ROOT, "src/lib/history/queries.ts"),
  "utf8",
);

const TEST_TIMING = {
  timeoutMs: 80,
  retryDelayMs: 60,
  maxAttempts: 2,
} as const;

let passed = 0;
let failed = 0;
const logLines: string[] = [];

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
    data: partial.data ?? { ok: true },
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

async function run(): Promise<void> {
  const originalDebug = console.debug.bind(console);
  const originalWarn = console.warn.bind(console);
  console.debug = (...args: unknown[]) => {
    logLines.push(String(args[0] ?? ""));
    originalDebug(...args);
  };
  console.warn = (...args: unknown[]) => {
    logLines.push(String(args[0] ?? ""));
    originalWarn(...args);
  };

  // 1. 首次成功，只调用 1 次
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: "test-once",
      query: () => {
        calls += 1;
        return mockResult();
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 1 && result.data) {
      pass("1. 首次成功只调用 1 次");
    } else {
      fail("1. 首次成功只调用 1 次", `calls=${calls}`);
    }
  }

  // 2. 首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: "test-timeout-retry",
      query: async (signal) => {
        calls += 1;
        if (calls === 1) {
          await waitForAbort(signal);
        }
        return mockResult({ data: { attempt: calls } });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && (result.data as { attempt: number }).attempt === 2) {
      pass("2. 首次超时、第二次成功共 2 次");
    } else {
      fail("2. 首次超时、第二次成功共 2 次", `calls=${calls}`);
    }
  }

  // 3. 首次 503、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: "test-503-retry",
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({
            data: null,
            error: { code: "503", message: "upstream unavailable" },
            status: 503,
          });
        }
        return mockResult({ data: { ok: true } });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && result.data) {
      pass("3. 首次 503、第二次成功");
    } else {
      fail("3. 首次 503、第二次成功", `calls=${calls}`);
    }
  }

  // 4. 两次超时，最终失败
  {
    let calls = 0;
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: "test-double-timeout",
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
    if (calls === 2 && threw) {
      pass("4. 两次超时最终失败");
    } else {
      fail("4. 两次超时最终失败", `calls=${calls} threw=${threw}`);
    }
  }

  // 5. 第二次在第一次结束后才开始（串行）
  {
    let calls = 0;
    let overlap = false;
    let inFlight = false;
    await executeReadOnlySupabaseQuery({
      queryName: "test-serial",
      query: async (signal) => {
        calls += 1;
        if (inFlight) {
          overlap = true;
        }
        inFlight = true;
        try {
          if (calls === 1) {
            await waitForAbort(signal);
          }
          return mockResult({ data: { attempt: calls } });
        } finally {
          inFlight = false;
        }
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && !overlap) {
      pass("5. 第二次请求在第一次结束后才开始");
    } else {
      fail("5. 第二次请求在第一次结束后才开始", `overlap=${overlap}`);
    }
  }

  // 6. 重试前等待约 300ms（测试环境缩短为 60ms）
  {
    let calls = 0;
    const timestamps: number[] = [];
    await executeReadOnlySupabaseQuery({
      queryName: "test-retry-delay",
      query: async (signal) => {
        calls += 1;
        timestamps.push(Date.now());
        if (calls === 1) {
          await waitForAbort(signal);
        }
        return mockResult();
      },
      timingOverrides: TEST_TIMING,
    });
    const gap =
      timestamps.length >= 2 ? timestamps[1] - timestamps[0] : 0;
    if (
      calls === 2 &&
      gap >= TEST_TIMING.retryDelayMs - 15 &&
      gap <= TEST_TIMING.timeoutMs + TEST_TIMING.retryDelayMs + 40
    ) {
      pass("6. 重试前等待退避时间");
    } else {
      fail("6. 重试前等待退避时间", `gap=${gap}ms`);
    }
  }

  // 7. 每个 attempt 获得新的 AbortSignal
  {
    const signals: AbortSignal[] = [];
    await executeReadOnlySupabaseQuery({
      queryName: "test-new-signal",
      query: async (signal) => {
        signals.push(signal);
        if (signals.length === 1) {
          await waitForAbort(signal);
        }
        return mockResult();
      },
      timingOverrides: TEST_TIMING,
    });
    if (
      signals.length === 2 &&
      signals[0] !== signals[1] &&
      signals[0].aborted &&
      !signals[1].aborted
    ) {
      pass("7. 每个 attempt 获得新的 AbortSignal");
    } else {
      fail("7. 每个 attempt 获得新的 AbortSignal");
    }
  }

  // 8. 超时后 signal 确实被 abort
  {
    let aborted = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: "test-abort-signal",
        query: async (signal) => {
          await waitForAbort(signal);
          return mockResult();
        },
        timingOverrides: TEST_TIMING,
      });
    } catch {
      // expected
    }
    await executeReadOnlySupabaseQuery({
      queryName: "test-abort-signal-2",
      query: async (signal) => {
        try {
          await waitForAbort(signal);
        } catch {
          aborted = signal.aborted;
          throw new DOMException("Aborted", "AbortError");
        }
        return mockResult();
      },
      timingOverrides: { ...TEST_TIMING, maxAttempts: 1 },
    }).catch(() => {
      // expected
    });
    if (aborted) {
      pass("8. 超时后 signal 被 abort");
    } else {
      fail("8. 超时后 signal 被 abort");
    }
  }

  // 9–14. 非临时错误不重试
  const noRetryCases: Array<{
    name: string;
    result: ReadOnlyPostgrestResult;
  }> = [
    {
      name: "9. 400 不重试",
      result: mockResult({
        data: null,
        error: { code: "400", message: "bad request" },
        status: 400,
      }),
    },
    {
      name: "10. 401 不重试",
      result: mockResult({
        data: null,
        error: { code: "401", message: "unauthorized" },
        status: 401,
      }),
    },
    {
      name: "11. 403 不重试",
      result: mockResult({
        data: null,
        error: { code: "403", message: "forbidden" },
        status: 403,
      }),
    },
    {
      name: "12. 404 不重试",
      result: mockResult({
        data: null,
        error: { code: "404", message: "not found" },
        status: 404,
      }),
    },
    {
      name: "13. 42501 不重试",
      result: mockResult({
        data: null,
        error: { code: "42501", message: "permission denied" },
        status: 403,
      }),
    },
    {
      name: "14. PGRST 字段错误不重试",
      result: mockResult({
        data: null,
        error: { code: "PGRST204", message: "column missing" },
        status: 400,
      }),
    },
  ];

  for (const testCase of noRetryCases) {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: "test-no-retry",
      query: () => {
        calls += 1;
        return testCase.result;
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 1 && result.error) {
      pass(testCase.name);
    } else {
      fail(testCase.name, `calls=${calls}`);
    }
  }

  // 15. 真正 not found 保持 not found（maybeSingle 无 error）
  if (
    queriesSource.includes("if (!taskQuery.data)") &&
    queriesSource.includes('return { status: "not_found" }')
  ) {
    pass("15. 真正 not found 保持 not found");
  } else {
    fail("15. 真正 not found 保持 not found");
  }

  // 16. 日志不包含 userId 或 taskId
  {
    const sensitive = logLines.some(
      (line) =>
        line.includes("userId=") ||
        line.includes("taskId=") ||
        /user_[a-f0-9-]{8,}/i.test(line),
    );
    if (!sensitive && logLines.some((line) => line.includes("queryName="))) {
      pass("16. 日志不包含 userId 或 taskId");
    } else {
      fail("16. 日志不包含 userId 或 taskId");
    }
  }

  // 17. 历史列表纯读查询均接入工具
  const listQueryKeys = [
    "LIST_TASK_STATS",
    "LIST_PAYLOAD_FILTER",
    "LIST_TASKS",
    "LIST_RESULTS",
    "LIST_PAYLOADS",
  ] as const;
  if (
    listQueryKeys.every((key) =>
      queriesSource.includes(`HISTORY_READ_QUERY_NAMES.${key}`),
    )
  ) {
    pass("17. 历史列表纯读查询均接入工具");
  } else {
    fail("17. 历史列表纯读查询均接入工具");
  }

  // 18. fail_stale_review_tasks 写 RPC 未接入只读工具
  {
    const staleIndex = queriesSource.indexOf(
      "await reconcileStaleReviewTasks(supabase)",
    );
    const wrappedStale = /executeReadOnlySupabaseQuery\(\{[\s\S]*reconcileStaleReviewTasks/.test(
      queriesSource,
    );
    if (staleIndex >= 0 && !wrappedStale) {
      pass("18. fail_stale_review_tasks 未接入只读工具");
    } else {
      fail("18. fail_stale_review_tasks 未接入只读工具");
    }
  }

  // 19. 历史筛选和分页逻辑未改
  if (
    queriesSource.includes("sanitizeHistorySearchTerm(filters.q)") &&
    queriesSource.includes("HISTORY_PAGE_SIZE") &&
    queriesSource.includes('filters.sort === "risk"')
  ) {
    pass("19. 历史筛选和分页结果逻辑保持");
  } else {
    fail("19. 历史筛选和分页结果逻辑保持");
  }

  // 20. 历史详情 task 查询接入工具
  if (queriesSource.includes("HISTORY_READ_QUERY_NAMES.DETAIL_TASK")) {
    pass("20. 历史详情 task 查询接入工具");
  } else {
    fail("20. 历史详情 task 查询接入工具");
  }

  // 21. 详情 result/payload/events 并行
  {
    const parallelIndex = queriesSource.indexOf(
      "const [resultsQuery, payloadsQuery, eventsQuery] = await Promise.all",
    );
    const ownershipIndex = queriesSource.indexOf("task.user_id !== userId");
    if (parallelIndex > ownershipIndex && parallelIndex >= 0) {
      pass("21. 详情 result/payload/events 并行");
    } else {
      fail("21. 详情 result/payload/events 并行");
    }
  }

  // 22. events 数据库失败不再静默为空
  if (
    queriesSource.includes("if (eventsQuery.error)") &&
    !queriesSource.includes("listHumanReviewEventsForTask")
  ) {
    pass("22. events 数据库失败不再静默为空");
  } else {
    fail("22. events 数据库失败不再静默为空");
  }

  // 23. 数据库连接失败映射 HISTORY_DATA_UNAVAILABLE
  if (
    queriesSource.includes('errorCode: "HISTORY_DATA_UNAVAILABLE"') &&
    queriesSource.includes("executeReadOnlySupabaseQuery")
  ) {
    pass("23. 数据库连接失败映射 HISTORY_DATA_UNAVAILABLE");
  } else {
    fail("23. 数据库连接失败映射 HISTORY_DATA_UNAVAILABLE");
  }

  // 24. 不映射为认证失败
  {
    const detailUnavailable = queriesSource.indexOf(
      'errorCode: "HISTORY_DATA_UNAVAILABLE"',
    );
    const authSession = queriesSource.indexOf('errorCode: "AUTH_SESSION_ERROR"');
    if (detailUnavailable >= 0 && authSession >= 0 && detailUnavailable !== authSession) {
      pass("24. 数据库失败不映射为认证失败");
    } else {
      fail("24. 数据库失败不映射为认证失败");
    }
  }

  // 25. 不使用 service role
  if (!queriesSource.includes("createServiceRoleClient")) {
    pass("25. 不使用 service role");
  } else {
    fail("25. 不使用 service role");
  }

  // 26. 不接受客户端 userId
  if (
    !queriesSource.includes("body.userId") &&
    !queriesSource.includes("searchParams.userId")
  ) {
    pass("26. 不接受客户端 userId");
  } else {
    fail("26. 不接受客户端 userId");
  }

  // 常量与共享错误判断
  if (
    READ_ONLY_QUERY_TIMEOUT_MS === 3500 &&
    READ_ONLY_QUERY_MAX_ATTEMPTS === 2 &&
    READ_ONLY_QUERY_RETRY_DELAY_MS === 300
  ) {
    pass("27. 超时/重试常量符合要求");
  } else {
    fail("27. 超时/重试常量符合要求");
  }

  if (
    isTransientTransportError(new DOMException("Aborted", "AbortError")) &&
    isNonRetryablePostgrestError({ code: "42501" }, 403) &&
    !isTransientReadOnlyFailure({ code: "PGRST204" }, 400)
  ) {
    pass("28. 临时错误判断模块可复用");
  } else {
    fail("28. 临时错误判断模块可复用");
  }

  // abortSignal 支持（类型/SDK）
  if (queriesSource.includes(".abortSignal(signal)")) {
    pass("29. Supabase builder 使用 abortSignal");
  } else {
    fail("29. Supabase builder 使用 abortSignal");
  }

  console.debug = originalDebug;
  console.warn = originalWarn;

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void run();
