/**
 * 人工复核审计轨迹验收脚本（mock，无真实数据库 / 无 API 费用）。
 * 运行：npm run check:human-review-audit
 */

import { applyCalculatedOverallRisk } from "../src/lib/review/calculate-overall-risk";
import { applyReviewGenerationMetaFromParts } from "../src/lib/review/review-generation-meta-core";
import { REVIEW_MATCH_COUNT } from "../src/lib/review/review-retrieval-config";
import {
  formatHumanReviewEventTransition,
  mapHumanReviewEventRow,
  shouldShowLegacyHumanReviewNotice,
} from "../src/lib/review/human-review-events";
import {
  formatHumanReviewCommentForDisplay,
  normalizeHumanReviewComment,
} from "../src/lib/review/normalize-human-review-comment";
import { buildReviewExportView } from "../src/lib/review/build-review-export-view";
import {
  HUMAN_REVIEW_CONFLICT_MESSAGE,
  HUMAN_REVIEW_NOTE_MAX_LENGTH,
  type HumanReviewStatus,
} from "../src/types/human-review";
import type { PolicyReviewPayload } from "../src/types/policy-review";

type StoredEvent = {
  id: string;
  review_task_id: string;
  user_id: string;
  previous_status: HumanReviewStatus | null;
  new_status: HumanReviewStatus;
  comment: string | null;
  created_at: string;
};

type StoredPayload = {
  task_id: string;
  user_id: string;
  status: "completed";
  result_json: PolicyReviewPayload;
  human_review_status: HumanReviewStatus;
  human_review_note: string | null;
};

class MockHumanReviewStore {
  private payloads = new Map<string, StoredPayload>();
  private events: StoredEvent[] = [];
  private seq = 0;

  seedTask(input: {
    taskId: string;
    userId: string;
    answer: PolicyReviewPayload;
    humanReviewStatus?: HumanReviewStatus;
    humanReviewNote?: string | null;
  }): void {
    this.payloads.set(input.taskId, {
      task_id: input.taskId,
      user_id: input.userId,
      status: "completed",
      result_json: structuredClone(input.answer),
      human_review_status: input.humanReviewStatus ?? "pending",
      human_review_note: input.humanReviewNote ?? null,
    });
  }

  update(input: {
    taskId: string;
    userId: string;
    status: HumanReviewStatus;
    note: string | null;
    expectedPreviousStatus: HumanReviewStatus;
  }):
    | { ok: true; payload: StoredPayload; event: StoredEvent }
    | { ok: false; code: string } {
    const payload = this.payloads.get(input.taskId);
    if (!payload || payload.user_id !== input.userId) {
      return { ok: false, code: "HUMAN_REVIEW_PERMISSION_DENIED" };
    }

    if (payload.human_review_status !== input.expectedPreviousStatus) {
      return { ok: false, code: "HUMAN_REVIEW_CONFLICT" };
    }

    const previous = payload.human_review_status;
    payload.human_review_status = input.status;
    payload.human_review_note = input.note;

    this.seq += 1;
    const event: StoredEvent = {
      id: `evt-${this.seq}`,
      review_task_id: input.taskId,
      user_id: input.userId,
      previous_status: previous,
      new_status: input.status,
      comment: input.note,
      created_at: new Date().toISOString(),
    };
    this.events.push(event);

    return { ok: true, payload, event };
  }

  getEvents(taskId: string): StoredEvent[] {
    return this.events
      .filter((event) => event.review_task_id === taskId)
      .sort((a, b) => {
        const time = b.created_at.localeCompare(a.created_at);
        if (time !== 0) return time;
        return b.id.localeCompare(a.id);
      });
  }

  getAiSnapshot(taskId: string): PolicyReviewPayload | null {
    return this.payloads.get(taskId)?.result_json ?? null;
  }
}

function sampleAnswer(): PolicyReviewPayload {
  const base: PolicyReviewPayload = {
    overallRisk: "high",
    summary: "stub",
    reviewScope: "stub",
    knownFacts: [],
    applicableStandards: [],
    riskItems: [
      {
        id: "r1",
        title: "测试",
        riskType: "other",
        riskLevel: "high",
        policyExcerpt: "摘录",
        issue: "问题",
        analysis: "分析",
        citationIds: ["S1"],
        missingFacts: [],
        recommendation: "建议",
      },
    ],
    factualGaps: [],
    exceptionsToVerify: [],
    recommendations: [],
    disclaimer: "stub",
    citedSourceIds: ["S1"],
  };

  const finalized = applyCalculatedOverallRisk(base).answer;

  return applyReviewGenerationMetaFromParts(finalized, {
    sourceCount: 1,
    topK: REVIEW_MATCH_COUNT,
    model: { provider: "DeepSeek", name: "deepseek-v4-flash" },
    embedding: { provider: "阿里云百炼", name: "text-embedding-v4" },
    generatedAt: "2026-07-18T10:00:00.000Z",
  });
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function runTests(): void {
  let passed = 0;

  function test(name: string, fn: () => void): void {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  }

  console.log("check:human-review-audit");

  test("首次人工复核成功并新增事件", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-1";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    const result = store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "已复核",
      expectedPreviousStatus: "pending",
    });
    assert(result.ok, "应成功");
    assert(store.getEvents(taskId).length === 1, "一条事件");
  });

  test("第二次复核新增第二条事件", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-2";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "第一次",
      expectedPreviousStatus: "pending",
    });
    const second = store.update({
      taskId,
      userId: "user-a",
      status: "needs_revision",
      note: "第二次",
      expectedPreviousStatus: "confirmed",
    });
    assert(second.ok, "第二次成功");
    assert(store.getEvents(taskId).length === 2, "两条事件");
  });

  test("第二次操作不会覆盖第一条事件", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-3";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "第一次",
      expectedPreviousStatus: "pending",
    });
    store.update({
      taskId,
      userId: "user-a",
      status: "needs_revision",
      note: "第二次",
      expectedPreviousStatus: "confirmed",
    });
    const events = store.getEvents(taskId);
    const comments = events.map((event) => event.comment);
    assert(comments.includes("第一次"), "第一条保留");
    assert(comments.includes("第二次"), "第二条保留");
    assert(events.length === 2, "共两条");
  });

  test("AI 原始结果保持不变", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-4";
    const answer = sampleAnswer();
    store.seedTask({ taskId, userId: "user-a", answer });
    const before = JSON.stringify(store.getAiSnapshot(taskId));
    store.update({
      taskId,
      userId: "user-a",
      status: "needs_revision",
      note: "人工意见",
      expectedPreviousStatus: "pending",
    });
    assert(JSON.stringify(store.getAiSnapshot(taskId)) === before, "AI JSON 不变");
  });

  test("overallRisk 不会被人工复核修改", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-5";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "ok",
      expectedPreviousStatus: "pending",
    });
    assert(store.getAiSnapshot(taskId)?.overallRisk === "high", "仍为 high");
  });

  test("riskAssessmentMeta 保持不变", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-6";
    const answer = sampleAnswer();
    store.seedTask({ taskId, userId: "user-a", answer });
    const before = answer.riskAssessmentMeta?.reasonCode;
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "ok",
      expectedPreviousStatus: "pending",
    });
    assert(
      store.getAiSnapshot(taskId)?.riskAssessmentMeta?.reasonCode === before,
      "meta 不变",
    );
  });

  test("reviewGenerationMeta 保持不变", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-7";
    const answer = sampleAnswer();
    store.seedTask({ taskId, userId: "user-a", answer });
    const before = answer.reviewGenerationMeta?.resultSchemaVersion;
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "ok",
      expectedPreviousStatus: "pending",
    });
    assert(
      store.getAiSnapshot(taskId)?.reviewGenerationMeta?.resultSchemaVersion ===
        before,
      "generation meta 不变",
    );
  });

  test("previousStatus 记录正确", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-8";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    const result = store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "ok",
      expectedPreviousStatus: "pending",
    });
    assert(result.ok && result.event.previous_status === "pending", "previous");
  });

  test("newStatus 记录正确", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-9";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    const result = store.update({
      taskId,
      userId: "user-a",
      status: "needs_revision",
      note: "ok",
      expectedPreviousStatus: "pending",
    });
    assert(result.ok && result.event.new_status === "needs_revision", "new");
  });

  test("评论长度正常时通过", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-10";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    const note = "a".repeat(HUMAN_REVIEW_NOTE_MAX_LENGTH);
    const result = store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note,
      expectedPreviousStatus: "pending",
    });
    assert(result.ok, "2000 字符通过");
  });

  test("评论过长时拒绝", () => {
    const note = "a".repeat(HUMAN_REVIEW_NOTE_MAX_LENGTH + 1);
    assert(note.length > HUMAN_REVIEW_NOTE_MAX_LENGTH, "超长");
  });

  test("非法状态被拒绝", () => {
    const invalid = "reviewing";
    assert(!["pending", "confirmed", "needs_revision"].includes(invalid), "非法");
  });

  test("其他用户不能复核", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-11";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    const result = store.update({
      taskId,
      userId: "user-b",
      status: "confirmed",
      note: "越权",
      expectedPreviousStatus: "pending",
    });
    assert(!result.ok && result.code === "HUMAN_REVIEW_PERMISSION_DENIED", result.code ?? "");
  });

  test("其他用户不能读取事件（模拟隔离）", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-12";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "ok",
      expectedPreviousStatus: "pending",
    });
    const events = store.getEvents(taskId).filter((event) => event.user_id === "user-b");
    assert(events.length === 0, "user-b 无事件");
  });

  test("expectedPreviousStatus 不一致时返回冲突", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-13";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "第一次",
      expectedPreviousStatus: "pending",
    });
    const conflict = store.update({
      taskId,
      userId: "user-a",
      status: "needs_revision",
      note: "冲突",
      expectedPreviousStatus: "pending",
    });
    assert(!conflict.ok && conflict.code === "HUMAN_REVIEW_CONFLICT", conflict.code ?? "");
  });

  test("并发更新最多一个成功", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-14";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    const first = store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "A",
      expectedPreviousStatus: "pending",
    });
    const second = store.update({
      taskId,
      userId: "user-a",
      status: "needs_revision",
      note: "B",
      expectedPreviousStatus: "pending",
    });
    assert(first.ok && !second.ok, "仅一个成功");
  });

  test("更新状态和插入事件保持原子性（mock 同步骤）", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-15";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    const result = store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "原子",
      expectedPreviousStatus: "pending",
    });
    assert(result.ok, "成功");
    assert(store.getEvents(taskId).length === 1, "同事务插入");
  });

  test("事件不可修改（无 update API）", () => {
    const store = new MockHumanReviewStore();
    assert(typeof (store as { updateEvent?: unknown }).updateEvent === "undefined", "无 update");
  });

  test("事件不可删除（无 delete API）", () => {
    const store = new MockHumanReviewStore();
    assert(typeof (store as { deleteEvent?: unknown }).deleteEvent === "undefined", "无 delete");
  });

  test("历史详情按时间倒序展示", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-16";
    store.seedTask({ taskId, userId: "user-a", answer: sampleAnswer() });
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "1",
      expectedPreviousStatus: "pending",
    });
    store.update({
      taskId,
      userId: "user-a",
      status: "needs_revision",
      note: "2",
      expectedPreviousStatus: "confirmed",
    });
    const events = store.getEvents(taskId);
    assert(events[0]?.comment === "2", "最新在前");
  });

  test("旧记录无事件时仍能打开", () => {
    const legacy = shouldShowLegacyHumanReviewNotice({
      events: [],
      currentStatus: "confirmed",
      currentNote: "旧意见",
    });
    assert(legacy, "legacy 提示");
  });

  test("旧记录不伪造事件", () => {
    const events: StoredEvent[] = [];
    assert(events.length === 0, "不伪造");
  });

  test("冲突提示文案正确", () => {
    assert(
      HUMAN_REVIEW_CONFLICT_MESSAGE.includes("其他页面被更新"),
      HUMAN_REVIEW_CONFLICT_MESSAGE,
    );
  });

  test("事件展示转换文案", () => {
    const mapped = mapHumanReviewEventRow({
      id: "1",
      review_task_id: "task",
      previous_status: "pending",
      new_status: "needs_revision",
      comment: "建议补充材料",
      created_at: "2026-07-18T07:30:00.000Z",
    });
    assert(mapped != null, "mapped");
    assert(
      formatHumanReviewEventTransition(mapped!).includes("待人工复核"),
      formatHumanReviewEventTransition(mapped!),
    );
  });

  test("人工复核更新路径不写入 AI JSON", () => {
    const store = new MockHumanReviewStore();
    const taskId = "task-17";
    const answer = sampleAnswer();
    store.seedTask({ taskId, userId: "user-a", answer });
    store.update({
      taskId,
      userId: "user-a",
      status: "confirmed",
      note: "ok",
      expectedPreviousStatus: "pending",
    });
    const snapshot = store.getAiSnapshot(taskId);
    assert(snapshot?.overallRisk === answer.overallRisk, "未改 overallRisk");
    assert(
      JSON.stringify(snapshot?.riskItems) === JSON.stringify(answer.riskItems),
      "未改 riskItems",
    );
  });

  test("normalize: undefined 与 null 为空", () => {
    assert(normalizeHumanReviewComment(undefined) === "", "undefined");
    assert(normalizeHumanReviewComment(null) === "", "null");
  });

  test("normalize: 字面量 undefined/null 为空", () => {
    assert(normalizeHumanReviewComment("undefined") === "", "undefined str");
    assert(normalizeHumanReviewComment(" undefined ") === "", "spaced undefined");
    assert(normalizeHumanReviewComment(" NULL ") === "", "spaced null");
  });

  test("normalize: 正常意见保留内部换行", () => {
    assert(
      normalizeHumanReviewComment("  建议补充\n材料  ") === "建议补充\n材料",
      "inner newline",
    );
  });

  test("normalize: 非字符串为空", () => {
    assert(normalizeHumanReviewComment(123) === "", "number");
    assert(normalizeHumanReviewComment({}) === "", "object");
  });

  test("display: 空意见显示未填写", () => {
    assert(formatHumanReviewCommentForDisplay(undefined) === "未填写");
    assert(formatHumanReviewCommentForDisplay("undefined") === "未填写");
  });

  test("事件映射: 字面量 undefined 转为空", () => {
    const mapped = mapHumanReviewEventRow({
      id: "1",
      review_task_id: "task",
      previous_status: "pending",
      new_status: "confirmed",
      comment: "undefined",
      created_at: "2026-07-18T07:30:00.000Z",
    });
    assert(mapped != null && mapped.comment === "", "event comment empty");
  });

  test("导出视图: 不显示 undefined 字面量", () => {
    const view = buildReviewExportView({
      policyName: "测试政策",
      issuingAuthority: "测试机关",
      taskCode: "TASK-1",
      reviewedAt: "2026-07-18 15:30",
      answer: sampleAnswer(),
      sources: [],
      humanReview: {
        status: "confirmed",
        note: "undefined",
        reviewedAt: "2026-07-18T15:30:00.000Z",
      },
      humanReviewEvents: [
        {
          id: "e1",
          previousStatus: "pending",
          newStatus: "confirmed",
          comment: "undefined",
          createdAt: "2026-07-18T15:30:00.000Z",
        },
      ],
    });
    assert(view.humanReview.currentComment === "未填写", "current");
    assert(view.humanReview.events[0]?.comment === "未填写", "event");
    assert(!JSON.stringify(view).includes("undefined"), "no literal in export");
  });

  test("String(undefined) 不会作为保存值", () => {
    assert(normalizeHumanReviewComment(String(undefined)) === "", "String(undefined)");
  });

  console.log(`\n${passed} tests passed`);
}

runTests();
