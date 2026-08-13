/**
 * 审查请求幂等与防重复提交验收脚本（无真实数据库）。
 * 运行：npm run check:review-idempotency
 */

import {
  isValidReviewRequestKey,
  mapReviewTaskStatusForClient,
  normalizeReviewRequestKey,
  REVIEW_DUPLICATE_FAILED_MESSAGE,
  REVIEW_DUPLICATE_PROCESSING_MESSAGE,
} from "../src/lib/review/review-idempotency";

type StoredTask = {
  id: string;
  userId: string;
  requestKey: string;
  status: "processing" | "completed" | "failed" | "draft";
  taskCode: string;
  errorCode?: string | null;
  answer?: { summary: string };
};

class MockReviewTaskStore {
  private tasks: StoredTask[] = [];
  private seq = 0;

  createOrGet(input: {
    userId: string;
    requestKey: string;
    policyName: string;
  }): { created: boolean; task: StoredTask } {
    const existing = this.tasks.find(
      (task) =>
        task.userId === input.userId && task.requestKey === input.requestKey,
    );
    if (existing) {
      return { created: false, task: existing };
    }

    this.seq += 1;
    const task: StoredTask = {
      id: `task-${this.seq}`,
      userId: input.userId,
      requestKey: input.requestKey,
      status: "processing",
      taskCode: `REV-TEST-${this.seq}`,
    };
    this.tasks.push(task);
    return { created: true, task };
  }

  countForUser(userId: string): number {
    return this.tasks.filter((task) => task.userId === userId).length;
  }

  countForRequest(userId: string, requestKey: string): number {
    return this.tasks.filter(
      (task) => task.userId === userId && task.requestKey === requestKey,
    ).length;
  }

  complete(taskId: string): void {
    const task = this.tasks.find((item) => item.id === taskId);
    if (task) {
      task.status = "completed";
      task.answer = { summary: "done" };
    }
  }

  fail(taskId: string, errorCode: string): void {
    const task = this.tasks.find((item) => item.id === taskId);
    if (task) {
      task.status = "failed";
      task.errorCode = errorCode;
    }
  }

  getById(taskId: string): StoredTask | undefined {
    return this.tasks.find((task) => task.id === taskId);
  }
}

type SubmitLock = {
  submitting: boolean;
  activePromise: Promise<void> | null;
};

function createSubmitLock(): SubmitLock {
  return { submitting: false, activePromise: null };
}

async function simulateClick(
  lock: SubmitLock,
  submit: () => Promise<void>,
): Promise<boolean> {
  if (lock.submitting || lock.activePromise) {
    return false;
  }
  lock.submitting = true;
  const run = submit().finally(() => {
    lock.submitting = false;
    lock.activePromise = null;
  });
  lock.activePromise = run;
  await run;
  return true;
}

async function simulateDoubleClick(
  lock: SubmitLock,
  submit: () => Promise<void>,
): Promise<number> {
  const first = simulateClick(lock, submit);
  const second = simulateClick(lock, submit);
  const results = await Promise.all([first, second]);
  return results.filter(Boolean).length;
}

function resolveDuplicateResponse(task: StoredTask) {
  const status = mapReviewTaskStatusForClient(task.status);
  if (task.status === "processing" || task.status === "draft") {
    return {
      ok: true as const,
      duplicated: true,
      task: { id: task.id, status },
      duplicateMessage: REVIEW_DUPLICATE_PROCESSING_MESSAGE,
    };
  }
  if (task.status === "failed") {
    return {
      ok: true as const,
      duplicated: true,
      task: { id: task.id, status, errorCode: task.errorCode ?? null },
      duplicateMessage: REVIEW_DUPLICATE_FAILED_MESSAGE,
    };
  }
  return {
    ok: true as const,
    duplicated: true,
    task: { id: task.id, status },
    answer: task.answer,
  };
}

let passed = 0;
let failed = 0;

function assert(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function runTests(): Promise<void> {
const userA = "user-a";
const userB = "user-b";
const requestKey1 = "11111111-1111-4111-8111-111111111111";
const requestKey2 = "22222222-2222-4222-8222-222222222222";

// 1. 正常单击只创建 1 条
{
  const store = new MockReviewTaskStore();
  const lock = createSubmitLock();
  let createCalls = 0;
  await simulateClick(lock, async () => {
    createCalls += 1;
    store.createOrGet({
      userId: userA,
      requestKey: requestKey1,
      policyName: "p1",
    });
  });
  assert("1 single click creates one task", createCalls === 1);
  assert("1 store has one task", store.countForUser(userA) === 1);
}

// 2. 快速双击只创建 1 条
{
  const store = new MockReviewTaskStore();
  const lock = createSubmitLock();
  let createCalls = 0;
  const clicks = await simulateDoubleClick(lock, async () => {
    createCalls += 1;
    store.createOrGet({
      userId: userA,
      requestKey: requestKey1,
      policyName: "p1",
    });
  });
  assert("2 double click only one accepted", clicks === 1);
  assert("2 only one create call", createCalls === 1);
  assert("2 only one task row", store.countForRequest(userA, requestKey1) === 1);
}

// 3. 连续 Enter 只创建 1 条（form submit 与按钮共用同一锁）
{
  const store = new MockReviewTaskStore();
  const lock = createSubmitLock();
  let createCalls = 0;
  const submit = async () => {
    createCalls += 1;
    store.createOrGet({
      userId: userA,
      requestKey: requestKey1,
      policyName: "p1",
    });
  };
  const clicks = await simulateDoubleClick(lock, submit);
  assert("3 enter spam only one submit", clicks === 1);
  assert("3 one task created", createCalls === 1);
}

// 4. 点击和 Enter 同时触发只创建 1 条
{
  const store = new MockReviewTaskStore();
  const lock = createSubmitLock();
  let createCalls = 0;
  const submit = async () => {
    createCalls += 1;
    store.createOrGet({
      userId: userA,
      requestKey: requestKey1,
      policyName: "p1",
    });
  };
  const clicks = await simulateDoubleClick(lock, submit);
  assert("4 click+enter race only one", clicks === 1 && createCalls === 1);
}

// 5. 同一 requestKey 并发 2 次只创建 1 条
{
  const store = new MockReviewTaskStore();
  const results = await Promise.all(
    Array.from({ length: 2 }, () =>
      Promise.resolve(
        store.createOrGet({
          userId: userA,
          requestKey: requestKey1,
          policyName: "p1",
        }),
      ),
    ),
  );
  const createdCount = results.filter((item) => item.created).length;
  assert("5 concurrent same key one created flag", createdCount === 1);
  assert(
    "5 concurrent same key one row",
    store.countForRequest(userA, requestKey1) === 1,
  );
}

// 6. 网络重试复用 requestKey 返回原任务
{
  const store = new MockReviewTaskStore();
  const first = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  const retry = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  assert(
    "6 retry reuses task",
    !retry.created && retry.task.id === first.task.id,
  );
}

// 7. 不同 requestKey 可创建新任务
{
  const store = new MockReviewTaskStore();
  store.createOrGet({ userId: userA, requestKey: requestKey1, policyName: "p1" });
  const second = store.createOrGet({
    userId: userA,
    requestKey: requestKey2,
    policyName: "p2",
  });
  assert("7 different requestKey creates new task", second.created);
  assert("7 user has two tasks", store.countForUser(userA) === 2);
}

// 8. 不同用户相同 requestKey 互不影响
{
  const store = new MockReviewTaskStore();
  const a = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  const b = store.createOrGet({
    userId: userB,
    requestKey: requestKey1,
    policyName: "p1",
  });
  assert("8 different users same key both created", a.created && b.created);
  assert("8 each user one task", store.countForUser(userA) === 1);
}

// 9. 原任务处理中重复请求返回处理中
{
  const store = new MockReviewTaskStore();
  const first = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  const dup = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  const response = resolveDuplicateResponse(dup.task);
  assert(
    "9 duplicate processing message",
    first.created &&
      !dup.created &&
      response.duplicated &&
      response.task.status === "processing" &&
      response.duplicateMessage === REVIEW_DUPLICATE_PROCESSING_MESSAGE,
  );
}

// 10. 原任务已完成重复请求返回原结果
{
  const store = new MockReviewTaskStore();
  const first = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  store.complete(first.task.id);
  const dup = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  const response = resolveDuplicateResponse(dup.task);
  assert(
    "10 duplicate completed returns answer",
    response.duplicated &&
      response.task.status === "completed" &&
      response.answer?.summary === "done",
  );
}

// 11. 原任务失败重复请求不自动新建
{
  const store = new MockReviewTaskStore();
  const first = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  store.fail(first.task.id, "REVIEW_MODEL_FAILED");
  const dup = store.createOrGet({
    userId: userA,
    requestKey: requestKey1,
    policyName: "p1",
  });
  const response = resolveDuplicateResponse(dup.task);
  assert(
    "11 duplicate failed no new task",
    !dup.created &&
      dup.task.id === first.task.id &&
      response.task.status === "failed" &&
      response.duplicateMessage === REVIEW_DUPLICATE_FAILED_MESSAGE,
  );
  assert(
    "11 still one task row",
    store.countForRequest(userA, requestKey1) === 1,
  );
}

// 12. 重新审查使用新 requestKey 创建新任务
{
  const store = new MockReviewTaskStore();
  store.createOrGet({ userId: userA, requestKey: requestKey1, policyName: "p1" });
  const rerun = store.createOrGet({
    userId: userA,
    requestKey: requestKey2,
    policyName: "p1",
  });
  assert("12 rerun new requestKey creates task", rerun.created);
  assert("12 rerun adds second task", store.countForUser(userA) === 2);
}

// 13. requestKey 校验
{
  assert("13 valid uuid accepted", isValidReviewRequestKey(requestKey1));
  assert(
    "13 normalized lowercase",
    normalizeReviewRequestKey(requestKey1.toUpperCase()) === requestKey1,
  );
  assert("13 invalid uuid rejected", normalizeReviewRequestKey("not-a-uuid") === null);
  assert("13 empty rejected", normalizeReviewRequestKey("") === null);
}

}

void runTests().then(() => {
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
});
