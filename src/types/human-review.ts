import type { HumanReviewEventRecord } from "@/lib/review/human-review-events";
import { normalizeHumanReviewComment } from "@/lib/review/normalize-human-review-comment";

export type HumanReviewStatus =
  | "pending"
  | "confirmed"
  | "needs_revision";

export const HUMAN_REVIEW_STATUS_OPTIONS = [
  "pending",
  "confirmed",
  "needs_revision",
] as const satisfies readonly HumanReviewStatus[];

export const HUMAN_REVIEW_STATUS_LABELS: Record<HumanReviewStatus, string> = {
  pending: "待人工复核",
  confirmed: "人工已确认",
  needs_revision: "需要修改",
};

export const HUMAN_REVIEW_NOTE_MAX_LENGTH = 2_000;

export const HUMAN_REVIEW_DISCLAIMER =
  "人工确认仅表示审查人员已复核本次初步分析，不代表完成法定公平竞争审查程序。";

export type HumanReviewInfo = {
  status: HumanReviewStatus;
  note: string;
  /** ISO 时间戳；pending 时为 null */
  reviewedAt: string | null;
};

export type HumanReviewUpdateRequest = {
  status: HumanReviewStatus;
  note: string;
  expectedPreviousStatus: HumanReviewStatus;
};

export type HumanReviewErrorCode =
  | "HUMAN_REVIEW_UNAUTHENTICATED"
  | "HUMAN_REVIEW_NOT_FOUND"
  | "HUMAN_REVIEW_RESULT_NOT_FOUND"
  | "HUMAN_REVIEW_INVALID_STATUS"
  | "HUMAN_REVIEW_NOTE_TOO_LONG"
  | "HUMAN_REVIEW_COMMENT_TOO_LONG"
  | "HUMAN_REVIEW_CONFLICT"
  | "HUMAN_REVIEW_TASK_NOT_COMPLETED"
  | "HUMAN_REVIEW_PERMISSION_DENIED"
  | "HUMAN_REVIEW_DATABASE_NOT_READY"
  | "HUMAN_REVIEW_UPDATE_FAILED"
  | "HUMAN_REVIEW_UNKNOWN_ERROR";

export const HUMAN_REVIEW_CONFLICT_MESSAGE =
  "该审查记录已在其他页面被更新，请刷新后重试。";

export type HumanReviewUpdateSuccess = {
  ok: true;
  humanReview: HumanReviewInfo;
  events: HumanReviewEventRecord[];
};

export type HumanReviewUpdateError = {
  ok: false;
  code: HumanReviewErrorCode;
  message: string;
};

export type HumanReviewUpdateResponse =
  | HumanReviewUpdateSuccess
  | HumanReviewUpdateError;

export function isHumanReviewStatus(value: unknown): value is HumanReviewStatus {
  return (
    typeof value === "string" &&
    (HUMAN_REVIEW_STATUS_OPTIONS as readonly string[]).includes(value)
  );
}

export function createDefaultHumanReview(): HumanReviewInfo {
  return {
    status: "pending",
    note: "",
    reviewedAt: null,
  };
}

export function mapHumanReviewFields(input: {
  human_review_status?: string | null;
  human_review_note?: string | null;
  reviewed_at?: string | null;
}): HumanReviewInfo {
  const status = isHumanReviewStatus(input.human_review_status)
    ? input.human_review_status
    : "pending";

  return {
    status,
    note: normalizeHumanReviewComment(input.human_review_note),
    reviewedAt:
      typeof input.reviewed_at === "string" && input.reviewed_at.length > 0
        ? input.reviewed_at
        : null,
  };
}
