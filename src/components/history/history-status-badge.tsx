import type { OverallRisk, ReviewStatus } from "@/types/history";

type BadgeTone = "neutral" | "success" | "warning" | "danger" | "accent";

const toneClassName: Record<BadgeTone, string> = {
  neutral: "border-border bg-background text-muted",
  success: "border-[#b7c9b5] bg-[#eef5ee] text-[#2f5d3a]",
  warning: "border-[#d6c7a1] bg-[#f7f1e4] text-[#7a5b20]",
  danger: "border-[#d4b5b5] bg-[#f7ecec] text-[#7a3030]",
  accent: "border-accent/20 bg-[#e8eef5] text-accent",
};

type HistoryStatusBadgeProps = {
  status: ReviewStatus;
};

function statusTone(status: ReviewStatus): BadgeTone {
  if (status === "已完成") return "success";
  if (status === "待补充资料") return "warning";
  if (status === "处理中") return "accent";
  if (status === "草稿") return "neutral";
  return "danger";
}

export function HistoryStatusBadge({ status }: HistoryStatusBadgeProps) {
  return (
    <span
      className={`inline-flex rounded-sm border px-2 py-0.5 text-xs font-medium ${toneClassName[statusTone(status)]}`}
    >
      {status}
    </span>
  );
}

type RiskLevelBadgeProps = {
  risk: OverallRisk | string;
};

function riskTone(risk: string): BadgeTone {
  if (risk === "较高") return "danger";
  if (
    risk === "中等" ||
    risk === "不确定" ||
    risk === "分析中" ||
    risk === "证据不足"
  ) {
    return "warning";
  }
  if (risk === "较低") return "success";
  return "neutral";
}

export function RiskLevelBadge({ risk }: RiskLevelBadgeProps) {
  return (
    <span
      className={`inline-flex rounded-sm border px-2 py-0.5 text-xs font-medium ${toneClassName[riskTone(risk)]}`}
    >
      {risk}
    </span>
  );
}
