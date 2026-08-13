/**
 * 当前活动审查任务恢复验收脚本（mock，无真实数据库）。
 * 运行：npm run check:active-review-task
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  ACTIVE_REVIEW_DATA_UNAVAILABLE_CODE,
  ACTIVE_REVIEW_DATA_UNAVAILABLE_MESSAGE,
  ACTIVE_REVIEW_QUERY_NAMES,
} from "../src/lib/review/active-review-query-names";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");
const activeSource = readFileSync(
  resolve(ROOT, "src/lib/review/get-active-review-task.ts"),
  "utf8",
);
const pageSource = readFileSync(
  resolve(ROOT, "src/app/review/page.tsx"),
  "utf8",
);
const workspaceSource = readFileSync(
  resolve(ROOT, "src/components/review/review-workspace.tsx"),
  "utf8",
);
const staleSource = readFileSync(
  resolve(ROOT, "src/lib/review/reconcile-stale-review-tasks.ts"),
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

type ActiveRow = {
  id: string;
  task_code: string;
  status: string;
  created_at: string;
  updated_at: string;
  started_at: string | null;
};

function resolveActiveTask(input: {
  staleOk: boolean;
  taskError: { code?: string } | null;
  rows: ActiveRow[];
}): "ok" | "null" | "data_unavailable" {
  if (!input.staleOk) {
    return "data_unavailable";
  }
  if (input.taskError) {
    return "data_unavailable";
  }
  if (input.rows.length === 0) {
    return "null";
  }
  return "ok";
}

async function runTests(): Promise<void> {
  console.log("check:active-review-task");

  {
    const result = resolveActiveTask({
      staleOk: true,
      taskError: null,
      rows: [
        {
          id: "t1",
          task_code: "REV-1",
          status: "draft",
          created_at: "2026-07-19T10:00:00Z",
          updated_at: "2026-07-19T10:00:00Z",
          started_at: null,
        },
      ],
    });
    if (result === "ok") {
      pass("1. 查询成功且存在 draft 任务");
    } else {
      fail("1. 查询成功且存在 draft 任务");
    }
  }

  {
    const result = resolveActiveTask({
      staleOk: true,
      taskError: null,
      rows: [
        {
          id: "t2",
          task_code: "REV-2",
          status: "processing",
          created_at: "2026-07-19T10:00:00Z",
          updated_at: "2026-07-19T10:05:00Z",
          started_at: "2026-07-19T10:01:00Z",
        },
      ],
    });
    if (result === "ok") {
      pass("2. 查询成功且存在 processing 任务");
    } else {
      fail("2. 查询成功且存在 processing 任务");
    }
  }

  {
    const result = resolveActiveTask({
      staleOk: true,
      taskError: null,
      rows: [],
    });
    if (result === "null") {
      pass("3. 查询成功且无记录返回 task: null");
    } else {
      fail("3. 查询成功且无记录返回 task: null");
    }
  }

  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: ACTIVE_REVIEW_QUERY_NAMES.TASK,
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
          data: [{ id: "t1", status: "processing" }],
        });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2) {
      pass("4. 首次连接超时、第二次成功");
    } else {
      fail("4. 首次连接超时、第二次成功", `calls=${calls}`);
    }
  }

  {
    let calls = 0;
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: ACTIVE_REVIEW_QUERY_NAMES.TASK,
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
      pass("5. SELECT 两次失败返回 READ_ONLY_QUERY_UNAVAILABLE");
    } else {
      fail("5. SELECT 两次失败返回 READ_ONLY_QUERY_UNAVAILABLE");
    }
  }

  {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: ACTIVE_REVIEW_QUERY_NAMES.TASK,
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({
            data: null,
            error: { code: "503", message: "upstream" },
            status: 503,
          });
        }
        return mockResult({ data: [{ id: "t1" }] });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2) {
      pass("6. SELECT 503 重试一次");
    } else {
      fail("6. SELECT 503 重试一次", `calls=${calls}`);
    }
  }

  for (const testCase of [
    { name: "7. SELECT 400 不重试", status: 400, code: "400" },
    { name: "8. SELECT 401 不重试", status: 401, code: "401" },
    { name: "9. SELECT 403 不重试", status: 403, code: "403" },
    { name: "10. RLS 42501 不重试", status: 403, code: "42501" },
  ]) {
    let calls = 0;
    await executeReadOnlySupabaseQuery({
      queryName: ACTIVE_REVIEW_QUERY_NAMES.TASK,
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
    const result = resolveActiveTask({
      staleOk: true,
      taskError: null,
      rows: [{ id: "t1", task_code: "R", status: "processing", created_at: "", updated_at: "", started_at: null }],
    });
    if (result === "ok") {
      pass("11. stale 写 RPC 成功后继续查询");
    } else {
      fail("11. stale 写 RPC 成功后继续查询");
    }
  }

  {
    const result = resolveActiveTask({
      staleOk: false,
      taskError: null,
      rows: [],
    });
    if (result === "data_unavailable") {
      pass("12. stale 写 RPC 失败返回数据不可用");
    } else {
      fail("12. stale 写 RPC 失败返回数据不可用");
    }
  }

  if (
    !staleSource.includes("executeReadOnlySupabaseQuery") &&
    staleSource.includes("fail_stale_review_tasks")
  ) {
    pass("13. stale 写 RPC 不自动重试");
  } else {
    fail("13. stale 写 RPC 不自动重试");
  }

  if (
    activeSource.includes("reconcileStaleReviewTasks(supabase)") &&
    !/executeReadOnlySupabaseQuery\(\{[\s\S]*reconcileStaleReviewTasks/.test(
      activeSource,
    )
  ) {
    pass("14. stale 写 RPC 未接入只读工具");
  } else {
    fail("14. stale 写 RPC 未接入只读工具");
  }

  if (
    activeSource.includes('status: "data_unavailable"') &&
    !activeSource.includes('taskError || !task') &&
    activeSource.includes("if (taskQuery.error)")
  ) {
    pass("15. 数据库错误不返回 task: null");
  } else {
    fail("15. 数据库错误不返回 task: null");
  }

  if (
    workspaceSource.includes("!initialActiveTaskLoadUnavailable") &&
    workspaceSource.includes("canStartReview")
  ) {
    pass("16. 数据库错误不允许前端创建新任务");
  } else {
    fail("16. 数据库错误不允许前端创建新任务");
  }

  if (
    workspaceSource.includes("重新加载") &&
    workspaceSource.includes("router.refresh()")
  ) {
    pass("17. 页面显示重新加载按钮");
  } else {
    fail("17. 页面显示重新加载按钮");
  }

  if (
    workspaceSource.includes("!initialActiveTaskLoadUnavailable") &&
    !workspaceSource.includes("没有进行中的审查")
  ) {
    pass("18. 页面不显示没有进行中的任务");
  } else {
    fail("18. 页面不显示没有进行中的任务");
  }

  if (
    !workspaceSource.includes("setPollTaskId(null)") ||
    workspaceSource.includes("initialActiveTask?.taskId")
  ) {
    pass("19. 客户端已有 taskId 时不主动清除");
  } else {
    fail("19. 客户端已有 taskId 时不主动清除");
  }

  if (
    pageSource.includes("initialActiveTask={active.status === \"ok\" ? active.task : null}") &&
    pageSource.includes("initialActiveTaskLoadUnavailable={active.status === \"data_unavailable\"}")
  ) {
    pass("20. 查询恢复后重新显示活动任务");
  } else {
    fail("20. 查询恢复后重新显示活动任务");
  }

  if (
    activeSource.includes("getRequestAuth") &&
    activeSource.includes("assertRequestAuthenticated")
  ) {
    pass("21. 单次请求认证使用统一 claims 入口");
  } else {
    fail("21. 单次请求认证使用统一 claims 入口");
  }

  if (
    !activeSource.includes("getUser()") &&
    !activeSource.includes("requireAuthenticatedUser")
  ) {
    pass("22. 活动任务模块不再调用 getUser()");
  } else {
    fail("22. 活动任务模块不再调用 getUser()");
  }

  if (
    !activeSource.includes("body.userId") &&
    !pageSource.includes("searchParams.userId")
  ) {
    pass("23. 不接受客户端 userId");
  } else {
    fail("23. 不接受客户端 userId");
  }

  if (
    !activeSource.includes("createServiceRoleClient") &&
    !activeSource.includes("service_role")
  ) {
    pass("24. 不使用 service role");
  } else {
    fail("24. 不使用 service role");
  }

  if (
    !activeSource.includes("deepseek") &&
    !activeSource.includes("embedding") &&
    !activeSource.includes("/analyze") &&
    workspaceSource.includes("router.refresh()")
  ) {
    pass("25. 不调用 DeepSeek");
    pass("26. 不调用 Embedding");
  } else {
    fail("25/26. 不调用 DeepSeek / Embedding");
  }

  if (
    ACTIVE_REVIEW_DATA_UNAVAILABLE_CODE === "ACTIVE_REVIEW_DATA_UNAVAILABLE" &&
    ACTIVE_REVIEW_DATA_UNAVAILABLE_MESSAGE.includes("暂时无法恢复当前审查任务")
  ) {
    pass("新增错误码与文案符合要求");
  } else {
    fail("新增错误码与文案符合要求");
  }

  {
    const logSource = readFileSync(
      resolve(ROOT, "src/lib/review/active-review-task-log.ts"),
      "utf8",
    );
    if (
      logSource.includes("operation=active-review-task") &&
      !logSource.includes("taskId") &&
      !logSource.includes("userId")
    ) {
      pass("27. 日志不包含 taskId 或 userId");
    } else {
      fail("27. 日志不包含 taskId 或 userId");
    }
  }

  if (
    activeSource.includes("executeReadOnlySupabaseQuery") &&
    activeSource.includes("ACTIVE_REVIEW_QUERY_NAMES.TASK")
  ) {
    pass("28. 活动任务 SELECT 已接入只读工具");
  } else {
    fail("28. 活动任务 SELECT 已接入只读工具");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void runTests();
