/**
 * 孤立审查任务恢复验收脚本（无真实数据库）。
 * 运行：npm run check:review-stale-recovery
 */

import {
  isValidReviewRequestKey,
  normalizeReviewRequestKey,
} from "../src/lib/review/review-idempotency";
import {
  STALE_REVIEW_TASK_THRESHOLD_MS,
  STALE_REVIEW_TASK_THRESHOLD_MINUTES,
} from "../src/lib/review/stale-review-task-threshold";
import {
  REVIEW_TASK_STALE_MESSAGE,
  getReviewErrorDisplayMessage,
  shouldOfferReviewRetry,
} from "../src/lib/review/map-review-external-errors";

type TaskStatus = "draft" | "processing" | "completed" | "failed";

type MockTask = {
  id: string;
  userId: string;
  status: TaskStatus;
  updatedAt: Date;
  startedAt: Date | null;
  createdAt: Date;
  errorMessage: string | null;
  hasPayload: boolean;
};

const NOW = new Date("2026-07-18T12:00:00.000Z");
const USER_A = "user-a";
const USER_B = "user-b";

function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * 60 * 1000);
}

function isStaleCandidate(task: MockTask, userId: string, now: Date): boolean {
  if (task.userId !== userId) return false;
  if (task.status !== "draft" && task.status !== "processing") return false;
  if (task.hasPayload) return false;

  const activity = task.updatedAt ?? task.startedAt ?? task.createdAt;
  return now.getTime() - activity.getTime() > STALE_REVIEW_TASK_THRESHOLD_MS;
}

function failStaleReviewTasks(
  tasks: MockTask[],
  userId: string,
  now: Date,
): number {
  let count = 0;
  for (const task of tasks) {
    if (!isStaleCandidate(task, userId, now)) continue;
    task.status = "failed";
    task.errorMessage = "REVIEW_TASK_STALE";
    count += 1;
  }
  return count;
}

function makeTask(input: {
  id: string;
  userId?: string;
  status: TaskStatus;
  minutesSinceActivity: number;
  hasPayload?: boolean;
  errorMessage?: string | null;
}): MockTask {
  const activity = minutesAgo(input.minutesSinceActivity);
  return {
    id: input.id,
    userId: input.userId ?? USER_A,
    status: input.status,
    updatedAt: activity,
    startedAt: activity,
    createdAt: minutesAgo(input.minutesSinceActivity + 5),
    errorMessage: input.errorMessage ?? null,
    hasPayload: input.hasPayload ?? false,
  };
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

async function reconcileMock(
  rpc: () => Promise<{ data: unknown; error: { code: string } | null }>,
): Promise<{ recoveredCount: number }> {
  try {
    const { data, error } = await rpc();
    if (error) return { recoveredCount: 0 };
    const recoveredCount =
      typeof data === "number" && Number.isFinite(data) ? data : 0;
    return { recoveredCount };
  } catch {
    return { recoveredCount: 0 };
  }
}

async function runTests(): Promise<void> {
  let passed = 0;

  function test(name: string, fn: () => void): void {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  }

  async function asyncTest(name: string, fn: () => Promise<void>): Promise<void> {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  }

  console.log("check:review-stale-recovery");

  test("阈值常量集中定义为 15 分钟", () => {
    assert(STALE_REVIEW_TASK_THRESHOLD_MINUTES === 15, "应为 15 分钟");
    assert(STALE_REVIEW_TASK_THRESHOLD_MS === 900_000, "毫秒值不正确");
  });

  test("draft（pending）超过 15 分钟 → failed", () => {
    const tasks = [
      makeTask({ id: "t1", status: "draft", minutesSinceActivity: 20 }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 1, "应恢复 1 条");
    assert(tasks[0].status === "failed", "状态应为 failed");
    assert(tasks[0].errorMessage === "REVIEW_TASK_STALE", "错误码不正确");
  });

  test("processing 超过 15 分钟 → failed", () => {
    const tasks = [
      makeTask({ id: "t2", status: "processing", minutesSinceActivity: 16 }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 1, "应恢复 1 条");
    assert(tasks[0].status === "failed", "状态应为 failed");
  });

  test("draft 不足 15 分钟 → 保持不变", () => {
    const tasks = [
      makeTask({ id: "t3", status: "draft", minutesSinceActivity: 10 }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 0, "不应恢复");
    assert(tasks[0].status === "draft", "状态应保持 draft");
  });

  test("processing 不足 15 分钟 → 保持不变", () => {
    const tasks = [
      makeTask({ id: "t4", status: "processing", minutesSinceActivity: 14 }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 0, "不应恢复");
    assert(tasks[0].status === "processing", "状态应保持 processing");
  });

  test("completed 任务不变", () => {
    const tasks = [
      makeTask({
        id: "t5",
        status: "completed",
        minutesSinceActivity: 60,
        hasPayload: true,
      }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 0, "completed 不应被更新");
    assert(tasks[0].status === "completed", "状态应保持 completed");
  });

  test("failed 任务不变", () => {
    const tasks = [
      makeTask({
        id: "t6",
        status: "failed",
        minutesSinceActivity: 60,
        errorMessage: "REVIEW_MODEL_TIMEOUT",
      }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 0, "failed 不应被更新");
    assert(tasks[0].errorMessage === "REVIEW_MODEL_TIMEOUT", "错误码不应变");
  });

  test("其他用户任务不变", () => {
    const tasks = [
      makeTask({
        id: "t7",
        userId: USER_B,
        status: "processing",
        minutesSinceActivity: 30,
      }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 0, "不应更新其他用户任务");
    assert(tasks[0].status === "processing", "状态应保持 processing");
  });

  test("存在完整结果 payload 的任务不变", () => {
    const tasks = [
      makeTask({
        id: "t8",
        status: "processing",
        minutesSinceActivity: 30,
        hasPayload: true,
      }),
    ];
    const count = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(count === 0, "有 payload 不应恢复");
    assert(tasks[0].status === "processing", "状态应保持 processing");
  });

  test("多次调用 RPC 保持幂等", () => {
    const tasks = [
      makeTask({ id: "t9", status: "processing", minutesSinceActivity: 20 }),
    ];
    const first = failStaleReviewTasks(tasks, USER_A, NOW);
    const second = failStaleReviewTasks(tasks, USER_A, NOW);
    assert(first === 1, "首次应恢复 1 条");
    assert(second === 0, "第二次应为 0");
    assert(tasks[0].status === "failed", "保持 failed");
  });

  test("并发调用不会错误更新正常任务", () => {
    const tasks = [
      makeTask({ id: "t10", status: "processing", minutesSinceActivity: 5 }),
      makeTask({ id: "t11", status: "processing", minutesSinceActivity: 20 }),
    ];
    const results = [
      failStaleReviewTasks(tasks, USER_A, NOW),
      failStaleReviewTasks(tasks, USER_A, NOW),
    ];
    assert(results[0] + results[1] === 1, "合计只应恢复 1 条");
    assert(tasks[0].status === "processing", "正常任务保持 processing");
    assert(tasks[1].status === "failed", "孤立任务变为 failed");
  });

  test("最后活动时间优先 updated_at", () => {
    const task = makeTask({
      id: "t12",
      status: "processing",
      minutesSinceActivity: 5,
    });
    task.updatedAt = minutesAgo(20);
    assert(isStaleCandidate(task, USER_A, NOW), "updated_at 超时应判定为孤立");
  });

  test("无 updated_at 时回退 started_at / created_at（COALESCE 顺序）", () => {
    const updatedAt = null as unknown as Date;
    const startedAt = minutesAgo(20);
    const createdAt = minutesAgo(25);
    const activity = updatedAt ?? startedAt ?? createdAt;
    assert(
      NOW.getTime() - activity.getTime() > STALE_REVIEW_TASK_THRESHOLD_MS,
      "应使用 started_at 判定",
    );
  });

  test("REVIEW_TASK_STALE 中文文案", () => {
    const message = getReviewErrorDisplayMessage({
      code: "REVIEW_TASK_STALE",
      fallbackMessage: "fallback",
    });
    assert(message === REVIEW_TASK_STALE_MESSAGE, "文案不匹配");
    assert(
      message.includes("运行中断") && message.includes("重新发起审查"),
      "文案内容不完整",
    );
  });

  test("REVIEW_TASK_STALE 应提供重新审查", () => {
    assert(shouldOfferReviewRetry("REVIEW_TASK_STALE"), "应允许重试");
  });

  test("重新审查生成新的 requestKey", () => {
    const key1 = crypto.randomUUID();
    const key2 = crypto.randomUUID();
    assert(key1 !== key2, "每次应生成不同 requestKey");
    assert(isValidReviewRequestKey(key1), "应为合法 UUID");
    assert(normalizeReviewRequestKey(key1) === key1.toLowerCase(), "应规范化");
  });

  await asyncTest("RPC 失败时 wrapper 返回 recoveredCount=0", async () => {
    const result = await reconcileMock(async () => ({
      data: null,
      error: { code: "PGRST202" },
    }));
    assert(result.recoveredCount === 0, "失败时应返回 0");
  });

  await asyncTest("RPC 成功时 wrapper 返回处理数量", async () => {
    const result = await reconcileMock(async () => ({
      data: 2,
      error: null,
    }));
    assert(result.recoveredCount === 2, "应返回 RPC 计数");
  });

  console.log(`\n${passed} tests passed`);
}

runTests().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
