import type { HumanReviewStatus } from "@/types/human-review";
import { HUMAN_REVIEW_STATUS_LABELS } from "@/types/human-review";

type BadgeTone = "neutral" | "success" | "warning" | "accent";

const toneClassName: Record<BadgeTone, string> = {
  neutral: "border-border bg-background text-muted",
  success: "border-[#b7c9b5] bg-[#eef5ee] text-[#2f5d3a]",
  warning: "border-[#d6c7a1] bg-[#f7f1e4] text-[#7a5b20]",
  accent: "border-accent/20 bg-[#e8eef5] text-accent",
};

function statusTone(status: HumanReviewStatus): BadgeTone {
  if (status === "confirmed") return "success";
  if (status === "needs_revision") return "warning";
  return "accent";
}

type Props = {
  status: HumanReviewStatus;
};

/** 人工复核状态徽章：文字标签 + 色调区分，不单靠颜色传达含义 */
export function HumanReviewStatusBadge({ status }: Props) {
  return (
    <span
      className={`inline-flex rounded-sm border px-2 py-0.5 text-xs font-medium ${toneClassName[statusTone(status)]}`}
    >
      {HUMAN_REVIEW_STATUS_LABELS[status]}
    </span>
  );
}
