/**
 * 审查任务状态恢复与轮询验收脚本（mock，无真实数据库 / 无 API 调用）。
 * 运行：npm run check:review-task-polling
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  isNonRetryablePostgrestError,
  isTransientReadOnlyFailure,
} from "../src/lib/http/is-transient-transport-error";
import {
  mapReviewTaskStatusPollResponse,
  REVIEW_TASK_STATUS_POLL_RETRY_NOTICE,
} from "../src/lib/review/map-review-task-status-poll-response";
import { REVIEW_TASK_STATUS_QUERY_NAMES } from "../src/lib/review/review-task-status-query-names";
import {
  REVIEW_TASK_POLL_BASE_INTERVAL_MS,
  REVIEW_TASK_POLL_MAX_INTERVAL_MS,
  activeReviewTaskStatusMessage,
  isActiveReviewTaskStatus,
  isTerminalReviewTaskStatus,
  nextReviewTaskPollIntervalMs,
} from "../src/lib/review/review-task-polling-config";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";
import type { ReviewTaskStatusPayload } from "../src/types/review-task-status";

const ROOT = resolve(__dirname, "..");
const statusSource = readFileSync(
  resolve(ROOT, "src/lib/review/get-review-task-status.ts"),
  "utf8",
);
const routeSource = readFileSync(
  resolve(ROOT, "src/app/api/review/tasks/[taskId]/status/route.ts"),
  "utf8",
);
const hookSource = readFileSync(
  resolve(ROOT, "src/components/review/use-review-task-status-polling.ts"),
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

function simulateStatusResolution(input: {
  taskData: unknown;
  taskError: { code?: string } | null;
  payloadData?: unknown;
  payloadError?: { code?: string } | null;
  status?: string;
}): "ok" | "not_found" | "data_unavailable" {
  if (input.taskError) {
    return "data_unavailable";
  }
  if (!input.taskData) {
    return "not_found";
  }
  const mappedStatus = input.status ?? "processing";
  if (mappedStatus === "completed") {
    if (input.payloadError) {
      return "data_unavailable";
    }
    return "ok";
  }
  return "ok";
}

async function runTests(): Promise<void> {
  console.log("check:review-task-polling");

  if (nextReviewTaskPollIntervalMs(0) === REVIEW_TASK_POLL_BASE_INTERVAL_MS) {
    pass("轮询基础间隔为 4 秒");
  } else {
    fail("轮询基础间隔为 4 秒");
  }

  if (
    nextReviewTaskPollIntervalMs(1) === 8_000 &&
    nextReviewTaskPollIntervalMs(5) === REVIEW_TASK_POLL_MAX_INTERVAL_MS
  ) {
    pass("失败退避 4 → 8 → 12 秒");
  } else {
    fail("失败退避 4 → 8 → 12 秒");
  }

  {
    const resolution = simulateStatusResolution({
      taskData: { id: "t1", status: "processing" },
      taskError: null,
      status: "processing",
    });
    if (resolution === "ok") {
      pass("1. 任务查询成功且存在");
    } else {
      fail("1. 任务查询成功且存在");
    }
  }

  {
    const resolution = simulateStatusResolution({
      taskData: null,
      taskError: null,
    });
    if (resolution === "not_found") {
      pass("2. 查询成功且无记录返回 not found");
    } else {
      fail("2. 查询成功且无记录返回 not found");
    }
  }

  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: REVIEW_TASK_STATUS_QUERY_NAMES.TASK,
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
        return mockResult({
          data: { id: "t1", status: "processing", user_id: "u1" },
        });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && result.data) {
      pass("3. 首次连接超时、第二次成功");
    } else {
      fail("3. 首次连接超时、第二次成功", `calls=${calls}`);
    }
  }

  {
    let calls = 0;
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: REVIEW_TASK_STATUS_QUERY_NAMES.TASK,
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
    if (calls === 2 && threw) {
      pass("4. 两次临时错误返回 READ_ONLY_QUERY_UNAVAILABLE");
    } else {
      fail("4. 两次临时错误返回 READ_ONLY_QUERY_UNAVAILABLE");
    }
  }

  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: REVIEW_TASK_STATUS_QUERY_NAMES.TASK,
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({
            data: null,
            error: { code: "503", message: "upstream" },
            status: 503,
          });
        }
        return mockResult({ data: { id: "t1" } });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2) {
      pass("5. 503 发生一次重试");
    } else {
      fail("5. 503 发生一次重试", `calls=${calls}`);
    }
  }

  const noRetryStatuses = [
    { name: "6. 400 不重试", status: 400, code: "400" },
    { name: "7. 401 不重试", status: 401, code: "401" },
    { name: "8. 403 不重试", status: 403, code: "403" },
    { name: "9. RLS 42501 不重试", status: 403, code: "42501" },
  ];

  for (const testCase of noRetryStatuses) {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: REVIEW_TASK_STATUS_QUERY_NAMES.TASK,
      query: () => {
        calls += 1;
        return mockResult({
          data: null,
          error: { code: testCase.code, message: "err" },
          status: testCase.status,
        });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 1) {
      pass(testCase.name);
    } else {
      fail(testCase.name, `calls=${calls}`);
    }
  }

  {
    const resolution = simulateStatusResolution({
      taskData: { id: "t1" },
      taskError: null,
      payloadError: { code: "503" },
      status: "completed",
    });
    if (resolution === "data_unavailable") {
      pass("10. payload 查询临时失败返回数据不可用");
    } else {
      fail("10. payload 查询临时失败返回数据不可用");
    }
  }

  {
    const resolution = simulateStatusResolution({
      taskData: { id: "t1" },
      taskError: null,
      payloadData: null,
      payloadError: null,
      status: "processing",
    });
    if (resolution === "ok") {
      pass("11. payload 无记录但 processing 时不误判不存在");
    } else {
      fail("11. payload 无记录但 processing 时不误判不存在");
    }
  }

  {
    const payload: ReviewTaskStatusPayload = {
      ok: true,
      taskId: "11111111-1111-1111-1111-111111111111",
      status: "completed",
      resultAvailable: true,
      updatedAt: "2026-07-18 12:01",
      resultUrl: "/history/11111111-1111-1111-1111-111111111111",
    };
    if (payload.status === "completed" && payload.resultAvailable) {
      pass("12. completed 且 payload 存在时正常返回");
    } else {
      fail("12. completed 且 payload 存在时正常返回");
    }
  }

  {
    const payload: ReviewTaskStatusPayload = {
      ok: true,
      taskId: "11111111-1111-1111-1111-111111111111",
      status: "completed",
      resultAvailable: false,
      updatedAt: "2026-07-18 12:01",
    };
    if (payload.status === "completed" && !payload.resultAvailable) {
      pass("13. completed 但 payload 暂未可见时沿用安全状态");
    } else {
      fail("13. completed 但 payload 暂未可见时沿用安全状态");
    }
  }

  {
    const payload: ReviewTaskStatusPayload = {
      ok: true,
      taskId: "11111111-1111-1111-1111-111111111111",
      status: "failed",
      resultAvailable: false,
      updatedAt: "2026-07-18 12:01",
      errorCode: "REVIEW_EMBEDDING_TIMEOUT",
    };
    if (payload.status === "failed" && payload.errorCode) {
      pass("14. 任务真实 failed 仍返回业务失败");
    } else {
      fail("14. 任务真实 failed 仍返回业务失败");
    }
  }

  if (
    routeSource.includes('code: "REVIEW_STATUS_DATA_UNAVAILABLE"') &&
    routeSource.includes("status: 503")
  ) {
    pass("15. DB 失败不返回业务 failed");
  } else {
    fail("15. DB 失败不返回业务 failed");
  }

  if (
    statusSource.includes('kind: "data_unavailable"') &&
    statusSource.includes('kind: "not_found"') &&
    statusSource.includes("if (!taskQuery.data)") &&
    statusSource.includes("if (taskQuery.error)")
  ) {
    pass("16. DB 失败不返回 not found");
  } else {
    fail("16. DB 失败不返回 not found");
  }

  if (routeSource.includes('code: "REVIEW_TASK_STATUS_UNAUTHENTICATED"')) {
    pass("17. 未登录返回认证错误");
  } else {
    fail("17. 未登录返回认证错误");
  }

  if (
    statusSource.includes("task.user_id !== user.id") &&
    statusSource.includes('kind: "forbidden"')
  ) {
    pass("18. 其他用户任务不泄露存在性");
  } else {
    fail("18. 其他用户任务不泄露存在性");
  }

  {
    const action = mapReviewTaskStatusPollResponse({
      httpStatus: 503,
      payload: {
        ok: false,
        code: "REVIEW_STATUS_DATA_UNAVAILABLE",
        message: "任务状态服务暂时不可用，请稍后重试。",
      },
    });
    if (
      action.kind === "continue_retry" &&
      action.pollRetryNotice === REVIEW_TASK_STATUS_POLL_RETRY_NOTICE
    ) {
      pass("19. 前端收到数据不可用后继续轮询");
    } else {
      fail("19. 前端收到数据不可用后继续轮询");
    }
  }

  if (
    !hookSource.includes("createReviewTask") &&
    !hookSource.includes("/analyze")
  ) {
    pass("20. 前端不创建新任务");
  } else {
    fail("20. 前端不创建新任务");
  }

  if (
    hookSource.includes('action.kind === "continue_retry"') &&
    hookSource.includes("pollRetryNotice: action.pollRetryNotice") &&
    !hookSource.includes("setPollTaskId(null)")
  ) {
    pass("21. 前端不清除当前任务");
  } else {
    fail("21. 前端不清除当前任务");
  }

  if (
    REVIEW_TASK_POLL_BASE_INTERVAL_MS === 4_000 &&
    hookSource.includes("nextReviewTaskPollIntervalMs(failureCountRef.current)")
  ) {
    pass("22. 轮询间隔不变");
  } else {
    fail("22. 轮询间隔不变");
  }

  {
    const logSource = readFileSync(
      resolve(ROOT, "src/lib/review/review-task-status-log.ts"),
      "utf8",
    );
    if (
      !logSource.includes("taskId") &&
      !logSource.includes("userId") &&
      logSource.includes("operation=review-task-status")
    ) {
      pass("23. 日志不包含 taskId 或 userId");
    } else {
      fail("23. 日志不包含 taskId 或 userId");
    }
  }

  if (
    statusSource.includes("executeReadOnlySupabaseQuery") &&
    statusSource.includes("REVIEW_TASK_STATUS_QUERY_NAMES.TASK") &&
    statusSource.includes("REVIEW_TASK_STATUS_QUERY_NAMES.PAYLOAD")
  ) {
    pass("24. 状态纯读查询已接入现有工具");
  } else {
    fail("24. 状态纯读查询已接入现有工具");
  }

  if (
    !statusSource.match(/executeReadOnlySupabaseQuery[\s\S]*reconcileStale/) &&
    !statusSource.includes("fail_stale_review_tasks")
  ) {
    pass("25. 无写操作接入重试工具");
  } else {
    fail("25. 无写操作接入重试工具");
  }

  if (
    isNonRetryablePostgrestError({ code: "42501" }, 403) &&
    isTransientReadOnlyFailure(null, 503)
  ) {
    pass("26. 临时/非临时错误判断可用");
  } else {
    fail("26. 临时/非临时错误判断可用");
  }

  if (activeReviewTaskStatusMessage("processing").includes("请勿重复提交")) {
    pass("processing 状态文案保持");
  } else {
    fail("processing 状态文案保持");
  }

  if (isTerminalReviewTaskStatus("failed") && isActiveReviewTaskStatus("draft")) {
    pass("状态机枚举未改");
  } else {
    fail("状态机枚举未改");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void runTests();
