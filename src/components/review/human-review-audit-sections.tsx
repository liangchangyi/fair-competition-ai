"use client";

import {
  formatHumanReviewEventTime,
  formatHumanReviewEventTransition,
  LEGACY_HUMAN_REVIEW_EVENTS_NOTICE,
  type HumanReviewEventRecord,
} from "@/lib/review/human-review-events";
import { formatHumanReviewCommentForDisplay } from "@/lib/review/normalize-human-review-comment";
import type { HumanReviewInfo } from "@/types/human-review";
import { HUMAN_REVIEW_STATUS_LABELS } from "@/types/human-review";

type CurrentStatusProps = {
  humanReview: HumanReviewInfo;
  updatedAtLabel?: string | null;
};

export function HumanReviewCurrentStatusSection({
  humanReview,
  updatedAtLabel,
}: CurrentStatusProps) {
  return (
    <section className="min-w-0 rounded-sm border border-border bg-surface px-4 py-4">
      <h2 className="text-sm font-semibold tracking-wide">当前人工复核状态</h2>
      <dl className="mt-3 space-y-2 text-sm leading-7">
        <div className="flex flex-wrap gap-x-2 gap-y-1">
          <dt className="text-muted">当前复核状态：</dt>
          <dd>{HUMAN_REVIEW_STATUS_LABELS[humanReview.status]}</dd>
        </div>
        <div>
          <dt className="text-muted">当前复核意见：</dt>
          <dd className="mt-1 break-words whitespace-pre-wrap">
            {formatHumanReviewCommentForDisplay(humanReview.note)}
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2 gap-y-1">
          <dt className="text-muted">最近更新时间：</dt>
          <dd>
            {updatedAtLabel ??
              humanReview.reviewedAt ??
              "本报告尚未经人工复核。"}
          </dd>
        </div>
      </dl>
    </section>
  );
}

type TimelineProps = {
  events: HumanReviewEventRecord[];
  showLegacyNotice: boolean;
};

export function HumanReviewEventTimeline({
  events,
  showLegacyNotice,
}: TimelineProps) {
  return (
    <section className="min-w-0 rounded-sm border border-border bg-[#f7f9fb] px-4 py-4">
      <h2 className="text-sm font-semibold tracking-wide">人工复核记录</h2>

      {showLegacyNotice ? (
        <p className="mt-2 break-words text-xs leading-6 text-muted">
          {LEGACY_HUMAN_REVIEW_EVENTS_NOTICE}
        </p>
      ) : null}

      {events.length === 0 ? (
        <p className="mt-3 text-sm text-muted">暂无人工复核记录。</p>
      ) : (
        <ol className="mt-3 space-y-4">
          {events.map((event) => (
            <li
              key={event.id}
              className="min-w-0 break-words rounded-sm border border-border bg-surface px-3 py-3 text-sm leading-7"
            >
              <p className="text-xs text-muted">
                {formatHumanReviewEventTime(event.createdAt)}
              </p>
              <p className="mt-1">
                <span className="text-muted">状态：</span>
                {formatHumanReviewEventTransition(event)}
              </p>
              <p className="mt-1">
                <span className="text-muted">意见：</span>
                {formatHumanReviewCommentForDisplay(event.comment)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
