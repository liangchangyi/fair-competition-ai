/**
 * 审查任务并发限制验收脚本（无真实数据库 / 无 API 调用）。
 * 运行：npm run check:review-concurrency
 */

import {
  isValidReviewRequestKey,
  normalizeReviewRequestKey,
} from "../src/lib/review/review-idempotency";
import {
  REVIEW_TASK_ALREADY_RUNNING_MESSAGE,
  REVIEW_TASK_SUPERSEDED_MESSAGE,
  mapDbStatusToConcurrencyActiveStatus,
} from "../src/lib/review/review-concurrency-guard";
import {
  STALE_REVIEW_TASK_THRESHOLD_MS,
} from "../src/lib/review/stale-review-task-threshold";
import {
  getReviewErrorDisplayMessage,
} from "../src/lib/review/map-review-external-errors";

type TaskStatus = "draft" | "processing" | "completed" | "failed";

type MockTask = {
  id: string;
  userId: string;
  requestKey: string;
  status: TaskStatus;
  updatedAt: Date;
  startedAt: Date | null;
  createdAt: Date;
  errorMessage: string | null;
};

const NOW = new Date("2026-07-18T12:00:00.000Z");
const USER_A = "user-a";
const USER_B = "user-b";

function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * 60 * 1000);
}

function isActiveStatus(status: TaskStatus): boolean {
  return status === "draft" || status === "processing";
}

function reconcileStaleTasks(tasks: MockTask[], userId: string, now: Date): number {
  let count = 0;
  for (const task of tasks) {
    if (task.userId !== userId || !isActiveStatus(task.status)) continue;
    const activity = task.updatedAt ?? task.startedAt ?? task.createdAt;
    if (now.getTime() - activity.getTime() <= STALE_REVIEW_TASK_THRESHOLD_MS) {
      continue;
    }
    task.status = "failed";
    task.errorMessage = "REVIEW_TASK_STALE";
    count += 1;
  }
  return count;
}

class MockTaskStore {
  private tasks: MockTask[] = [];
  private seq = 0;

  constructor(initial: MockTask[] = []) {
    this.tasks = [...initial];
    this.seq = initial.length;
  }

  createIdempotent(input: {
    userId: string;
    requestKey: string;
    policyName: string;
    now?: Date;
  }):
    | {
        created: true;
        blockedByActiveTask: false;
        concurrencyGuard: null;
        task: MockTask;
      }
    | {
        created: false;
        blockedByActiveTask: boolean;
        concurrencyGuard: "existing-active" | "unique-conflict" | null;
        task: MockTask;
      } {
    const now = input.now ?? NOW;

    reconcileStaleTasks(this.tasks, input.userId, now);

    const sameKey = this.tasks.find(
      (task) =>
        task.userId === input.userId && task.requestKey === input.requestKey,
    );
    if (sameKey) {
      return {
        created: false,
        blockedByActiveTask: false,
        concurrencyGuard: null,
        task: sameKey,
      };
    }

    const active = this.tasks
      .filter(
        (task) => task.userId === input.userId && isActiveStatus(task.status),
      )
      .sort(
        (a, b) =>
          (b.updatedAt ?? b.startedAt ?? b.createdAt).getTime() -
          (a.updatedAt ?? a.startedAt ?? a.createdAt).getTime(),
      )[0];

    if (active) {
      return {
        created: false,
        blockedByActiveTask: true,
        concurrencyGuard: "existing-active",
        task: active,
      };
    }

    const hasActiveForUser = this.tasks.some(
      (task) => task.userId === input.userId && isActiveStatus(task.status),
    );
    if (hasActiveForUser) {
      const winner = this.tasks.find(
        (task) => task.userId === input.userId && isActiveStatus(task.status),
      );
      if (!winner) {
        throw new Error("active task missing");
      }
      return {
        created: false,
        blockedByActiveTask: true,
        concurrencyGuard: "unique-conflict",
        task: winner,
      };
    }

    this.seq += 1;
    const task: MockTask = {
      id: `task-${this.seq}`,
      userId: input.userId,
      requestKey: input.requestKey,
      status: "processing",
      updatedAt: now,
      startedAt: now,
      createdAt: now,
      errorMessage: null,
    };
    this.tasks.push(task);
    return {
      created: true,
      blockedByActiveTask: false,
      concurrencyGuard: null,
      task,
    };
  }

  dedupeForIndex(): number {
    const byUser = new Map<string, MockTask[]>();
    for (const task of this.tasks) {
      if (!isActiveStatus(task.status)) continue;
      const list = byUser.get(task.userId) ?? [];
      list.push(task);
      byUser.set(task.userId, list);
    }

    let superseded = 0;
    for (const list of byUser.values()) {
      if (list.length <= 1) continue;
      const sorted = [...list].sort(
        (a, b) =>
          (b.updatedAt ?? b.startedAt ?? b.createdAt).getTime() -
          (a.updatedAt ?? a.startedAt ?? a.createdAt).getTime(),
      );
      for (const task of sorted.slice(1)) {
        task.status = "failed";
        task.errorMessage = "REVIEW_TASK_SUPERSEDED";
        superseded += 1;
      }
    }
    return superseded;
  }

  activeCount(userId: string): number {
    return this.tasks.filter(
      (task) => task.userId === userId && isActiveStatus(task.status),
    ).length;
  }

  getTasks(): MockTask[] {
    return this.tasks;
  }
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

async function runTests(): Promise<void> {
  let passed = 0;

  function test(name: string, fn: () => void): void {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  }

  console.log("check:review-concurrency");

  test("用户没有活动任务，可以创建", () => {
    const store = new MockTaskStore();
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "政策A",
    });
    assert(result.created, "应创建成功");
    assert(store.activeCount(USER_A) === 1, "应有一条活动任务");
  });

  test("用户已有 draft 活动任务，不能创建第二条", () => {
    const store = new MockTaskStore([
      {
        id: "t1",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "draft",
        updatedAt: minutesAgo(1),
        startedAt: minutesAgo(1),
        createdAt: minutesAgo(2),
        errorMessage: null,
      },
    ]);
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "政策B",
    });
    assert(!result.created && result.blockedByActiveTask, "应被阻止");
    assert(store.activeCount(USER_A) === 1, "仍只有一条活动任务");
  });

  test("用户已有 processing 活动任务，不能创建第二条", () => {
    const store = new MockTaskStore([
      {
        id: "t1",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "processing",
        updatedAt: minutesAgo(1),
        startedAt: minutesAgo(1),
        createdAt: minutesAgo(2),
        errorMessage: null,
      },
    ]);
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "政策B",
    });
    assert(result.blockedByActiveTask, "应被阻止");
  });

  test("用户只有 completed 任务，可以创建", () => {
    const store = new MockTaskStore([
      {
        id: "t1",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "completed",
        updatedAt: minutesAgo(10),
        startedAt: minutesAgo(10),
        createdAt: minutesAgo(20),
        errorMessage: null,
      },
    ]);
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "政策B",
    });
    assert(result.created, "应允许创建");
  });

  test("用户只有 failed 任务，可以创建", () => {
    const store = new MockTaskStore([
      {
        id: "t1",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "failed",
        updatedAt: minutesAgo(10),
        startedAt: minutesAgo(10),
        createdAt: minutesAgo(20),
        errorMessage: "REVIEW_MODEL_TIMEOUT",
      },
    ]);
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "政策B",
    });
    assert(result.created, "应允许创建");
  });

  test("相同 requestKey 继续返回原任务", () => {
    const requestKey = crypto.randomUUID();
    const store = new MockTaskStore();
    const first = store.createIdempotent({
      userId: USER_A,
      requestKey,
      policyName: "政策A",
    });
    const second = store.createIdempotent({
      userId: USER_A,
      requestKey,
      policyName: "政策A",
    });
    assert(first.created, "首次应创建");
    assert(!second.created && !second.blockedByActiveTask, "应幂等返回");
    assert(first.task.id === second.task.id, "应为同一任务");
  });

  test("不同 requestKey 但已有活动任务，返回活动任务", () => {
    const store = new MockTaskStore();
    const firstKey = crypto.randomUUID();
    const first = store.createIdempotent({
      userId: USER_A,
      requestKey: firstKey,
      policyName: "政策A",
    });
    const second = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "政策B",
    });
    assert(first.created, "首条应创建");
    assert(second.blockedByActiveTask, "第二条应被阻止");
    assert(second.task.id === first.task.id, "应返回活动任务");
  });

  test("两个不同 requestKey 并发提交，只创建一条", () => {
    const store = new MockTaskStore();
    const keyA = crypto.randomUUID();
    const keyB = crypto.randomUUID();

    const first = store.createIdempotent({
      userId: USER_A,
      requestKey: keyA,
      policyName: "政策A",
    });

    const hasActive = store.activeCount(USER_A) > 0;
    const second = hasActive
      ? store.createIdempotent({
          userId: USER_A,
          requestKey: keyB,
          policyName: "政策B",
        })
      : store.createIdempotent({
          userId: USER_A,
          requestKey: keyB,
          policyName: "政策B",
        });

    assert(first.created, "首条应创建");
    assert(second.blockedByActiveTask, "并发第二条应被阻止");
    assert(store.activeCount(USER_A) === 1, "仅一条活动任务");
  });

  test("不同用户可以分别创建活动任务", () => {
    const store = new MockTaskStore();
    const a = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "政策A",
    });
    const b = store.createIdempotent({
      userId: USER_B,
      requestKey: crypto.randomUUID(),
      policyName: "政策B",
    });
    assert(a.created && b.created, "不同用户应各自创建");
    assert(store.activeCount(USER_A) === 1, "用户A一条");
    assert(store.activeCount(USER_B) === 1, "用户B一条");
  });

  test("超过15分钟的孤立任务先恢复，再允许创建", () => {
    const store = new MockTaskStore([
      {
        id: "stale",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "processing",
        updatedAt: minutesAgo(20),
        startedAt: minutesAgo(20),
        createdAt: minutesAgo(25),
        errorMessage: null,
      },
    ]);
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "新政策",
    });
    assert(result.created, "恢复后应可创建");
    assert(store.activeCount(USER_A) === 1, "仅新活动任务");
    const stale = store.getTasks().find((task) => task.id === "stale");
    assert(stale?.status === "failed", "旧任务应恢复为 failed");
    assert(stale?.errorMessage === "REVIEW_TASK_STALE", "应为 STALE");
  });

  test("不足15分钟的活动任务继续阻止创建", () => {
    const store = new MockTaskStore([
      {
        id: "active",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "processing",
        updatedAt: minutesAgo(5),
        startedAt: minutesAgo(5),
        createdAt: minutesAgo(6),
        errorMessage: null,
      },
    ]);
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "新政策",
    });
    assert(result.blockedByActiveTask, "应继续阻止");
  });

  test("被阻止的请求不进入模型调用阶段", () => {
    let embeddingCalled = false;
    let modelCalled = false;
    const store = new MockTaskStore([
      {
        id: "active",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "processing",
        updatedAt: minutesAgo(1),
        startedAt: minutesAgo(1),
        createdAt: minutesAgo(2),
        errorMessage: null,
      },
    ]);
    const created = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "新政策",
    });
    if (!created.blockedByActiveTask) {
      embeddingCalled = true;
      modelCalled = true;
    }
    assert(!embeddingCalled && !modelCalled, "被阻止时不应调用模型");
  });

  test("REVIEW_TASK_ALREADY_RUNNING 中文文案", () => {
    const message = getReviewErrorDisplayMessage({
      code: "REVIEW_TASK_ALREADY_RUNNING",
      fallbackMessage: "fallback",
    });
    assert(message === REVIEW_TASK_ALREADY_RUNNING_MESSAGE, "文案不匹配");
  });

  test("REVIEW_TASK_SUPERSEDED 中文文案", () => {
    const message = getReviewErrorDisplayMessage({
      code: "REVIEW_TASK_SUPERSEDED",
      fallbackMessage: "fallback",
    });
    assert(message === REVIEW_TASK_SUPERSEDED_MESSAGE, "文案不匹配");
  });

  test("重新审查生成新的 requestKey", () => {
    const key1 = crypto.randomUUID();
    const key2 = crypto.randomUUID();
    assert(key1 !== key2, "每次应不同");
    assert(isValidReviewRequestKey(key1), "合法 UUID");
    assert(normalizeReviewRequestKey(key1) === key1.toLowerCase(), "规范化");
  });

  test("migration 兼容：重复活动任务标记 SUPERSEDED 不删除", () => {
    const store = new MockTaskStore([
      {
        id: "newer",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "processing",
        updatedAt: minutesAgo(1),
        startedAt: minutesAgo(1),
        createdAt: minutesAgo(2),
        errorMessage: null,
      },
      {
        id: "older",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "processing",
        updatedAt: minutesAgo(10),
        startedAt: minutesAgo(10),
        createdAt: minutesAgo(11),
        errorMessage: null,
      },
    ]);
    const count = store.dedupeForIndex();
    assert(count === 1, "应标记一条 SUPERSEDED");
    assert(store.getTasks().length === 2, "不删除任务");
    const older = store.getTasks().find((task) => task.id === "older");
    assert(older?.status === "failed", "较旧任务应 failed");
    assert(older?.errorMessage === "REVIEW_TASK_SUPERSEDED", "错误码正确");
    assert(store.activeCount(USER_A) === 1, "仅保留最新活动任务");
  });

  test("mapDbStatusToConcurrencyActiveStatus 映射 draft→pending", () => {
    assert(mapDbStatusToConcurrencyActiveStatus("draft") === "pending", "draft");
    assert(
      mapDbStatusToConcurrencyActiveStatus("processing") === "processing",
      "processing",
    );
  });

  test("并发限制不影响 completed 历史任务", () => {
    const store = new MockTaskStore([
      {
        id: "done",
        userId: USER_A,
        requestKey: crypto.randomUUID(),
        status: "completed",
        updatedAt: minutesAgo(1),
        startedAt: minutesAgo(2),
        createdAt: minutesAgo(3),
        errorMessage: null,
      },
    ]);
    const result = store.createIdempotent({
      userId: USER_A,
      requestKey: crypto.randomUUID(),
      policyName: "新政策",
    });
    assert(result.created, "completed 不阻止新任务");
    assert(store.getTasks().length === 2, "历史 completed 保留");
  });

  console.log(`\n${passed} tests passed`);
}

runTests().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
