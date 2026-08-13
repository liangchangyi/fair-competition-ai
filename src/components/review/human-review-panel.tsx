"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDateTimeStable } from "@/lib/history/format";
import type { HumanReviewEventRecord } from "@/lib/review/human-review-events";
import { normalizeHumanReviewComment } from "@/lib/review/normalize-human-review-comment";
import {
  HUMAN_REVIEW_DISCLAIMER,
  HUMAN_REVIEW_NOTE_MAX_LENGTH,
  HUMAN_REVIEW_STATUS_LABELS,
  HUMAN_REVIEW_STATUS_OPTIONS,
  type HumanReviewInfo,
  type HumanReviewStatus,
  type HumanReviewUpdateResponse,
} from "@/types/human-review";

function displayReviewedAt(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)) {
    return value;
  }
  return formatDateTimeStable(value);
}

type Props = {
  taskId: string | null;
  initial: HumanReviewInfo;
  disabled?: boolean;
  onSaved?: (info: HumanReviewInfo) => void;
  onEventsUpdated?: (events: HumanReviewEventRecord[]) => void;
};

export function HumanReviewPanel({
  taskId,
  initial,
  disabled = false,
  onSaved,
  onEventsUpdated,
}: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<HumanReviewStatus>(initial.status);
  const [note, setNote] = useState(() => normalizeHumanReviewComment(initial.note));
  const [lastKnownStatus, setLastKnownStatus] = useState<HumanReviewStatus>(
    initial.status,
  );
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );
  const savingRef = useRef(false);

  async function handleSave() {
    if (!taskId || savingRef.current || disabled) return;

    savingRef.current = true;
    setSaving(true);
    setSuccessMessage(null);
    setError(null);

    try {
      const normalizedNote = normalizeHumanReviewComment(note);
      const response = await fetch(`/api/review/${taskId}/human-review`, {
        method: "PATCH",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          note: normalizedNote,
          expectedPreviousStatus: lastKnownStatus,
        }),
      });
      const payload = (await response.json()) as HumanReviewUpdateResponse;

      if (!payload.ok) {
        setError({ code: payload.code, message: payload.message });
        return;
      }

      const saved: HumanReviewInfo = {
        status: payload.humanReview.status,
        note: normalizeHumanReviewComment(payload.humanReview.note),
        reviewedAt: payload.humanReview.reviewedAt
          ? displayReviewedAt(payload.humanReview.reviewedAt)
          : null,
      };
      setStatus(saved.status);
      setNote(saved.note);
      setLastKnownStatus(saved.status);
      setSuccessMessage("人工复核结果已保存");
      onSaved?.(saved);
      onEventsUpdated?.(payload.events);
    } catch {
      setError({
        code: "HUMAN_REVIEW_UNKNOWN_ERROR",
        message: "人工复核保存失败，请检查网络后重试",
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section
      aria-label="人工复核"
      className="rounded-sm border border-border bg-[#f7f9fb] px-4 py-4"
    >
      <h3 className="text-sm font-semibold tracking-wide text-foreground">
        保存人工复核
      </h3>
      <p className="mt-2 text-xs leading-6 text-muted">
        {HUMAN_REVIEW_DISCLAIMER}
      </p>

      <fieldset className="mt-4 space-y-2" disabled={disabled || saving || !taskId}>
        <legend className="text-xs font-medium tracking-wide text-muted">
          复核状态
        </legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {HUMAN_REVIEW_STATUS_OPTIONS.map((option) => (
            <label
              key={option}
              className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-border bg-surface px-3 py-2 text-sm"
            >
              <input
                type="radio"
                name={`human-review-status-${taskId ?? "new"}`}
                value={option}
                checked={status === option}
                onChange={() => setStatus(option)}
                className="accent-accent"
              />
              {HUMAN_REVIEW_STATUS_LABELS[option]}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-4 block">
        <span className="text-xs font-medium tracking-wide text-muted">
          复核意见
        </span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          disabled={disabled || saving || !taskId}
          rows={4}
          placeholder="填写人工复核意见、需补充的事实或需要调整的分析。"
          className="mt-2 w-full rounded-sm border border-border bg-surface px-3 py-2 text-sm leading-7 text-foreground outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        />
        <span className="mt-1 block text-xs text-muted">
          {note.length}/{HUMAN_REVIEW_NOTE_MAX_LENGTH}
        </span>
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            void handleSave();
          }}
          disabled={disabled || saving || !taskId}
          aria-busy={saving}
          className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {saving ? "正在保存…" : "保存复核结果"}
        </button>
        {!taskId ? (
          <p className="text-xs text-muted">审查完成后可保存人工复核。</p>
        ) : null}
      </div>

      {successMessage ? (
        <p role="status" className="mt-3 text-sm text-accent">
          {successMessage}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-3 rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
        >
          <p>{error.message}</p>
          <p className="mt-1 text-xs">安全错误代码：{error.code}</p>
          {error.code === "HUMAN_REVIEW_CONFLICT" ? (
            <button
              type="button"
              className="mt-3 inline-flex h-9 items-center justify-center rounded-sm border border-[#d4b5b5] bg-white px-3 text-xs text-[#7a3030] hover:bg-[#f7f9fb]"
              onClick={() => {
                router.refresh();
              }}
            >
              重新加载
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
