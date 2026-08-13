import { normalizeHumanReviewComment } from "@/lib/review/normalize-human-review-comment";
import type { HumanReviewStatus } from "@/types/human-review";
import {
  HUMAN_REVIEW_STATUS_LABELS,
  isHumanReviewStatus,
} from "@/types/human-review";

export const LEGACY_HUMAN_REVIEW_EVENTS_NOTICE =
  "该记录的早期人工复核操作未保存完整历史。";

export type HumanReviewEventRecord = {
  id: string;
  previousStatus: HumanReviewStatus | null;
  newStatus: HumanReviewStatus;
  comment: string;
  createdAt: string;
};

export type HumanReviewEventRow = {
  id: string;
  review_task_id: string;
  previous_status: string | null;
  new_status: string;
  comment: string | null;
  created_at: string;
};

export function mapHumanReviewEventRow(
  row: HumanReviewEventRow,
): HumanReviewEventRecord | null {
  if (!isHumanReviewStatus(row.new_status)) {
    return null;
  }

  const previousStatus =
    row.previous_status && isHumanReviewStatus(row.previous_status)
      ? row.previous_status
      : null;

  return {
    id: row.id,
    previousStatus,
    newStatus: row.new_status,
    comment: normalizeHumanReviewComment(row.comment),
    createdAt: row.created_at,
  };
}

export function formatHumanReviewEventTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    return iso;
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatHumanReviewEventTransition(
  event: HumanReviewEventRecord,
): string {
  const fromLabel = event.previousStatus
    ? HUMAN_REVIEW_STATUS_LABELS[event.previousStatus]
    : "—";
  const toLabel = HUMAN_REVIEW_STATUS_LABELS[event.newStatus];
  return `${fromLabel} → ${toLabel}`;
}

export function shouldShowLegacyHumanReviewNotice(input: {
  events: HumanReviewEventRecord[];
  currentStatus: HumanReviewStatus;
  currentNote: string;
}): boolean {
  if (input.events.length > 0) {
    return false;
  }
  return (
    input.currentStatus !== "pending" ||
    normalizeHumanReviewComment(input.currentNote).length > 0
  );
}
