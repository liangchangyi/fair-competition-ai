type StatusBadgeProps = {
  label: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "accent";
};

const toneClassName: Record<NonNullable<StatusBadgeProps["tone"]>, string> = {
  neutral: "border-border bg-background text-muted",
  success: "border-[#b7c9b5] bg-[#eef5ee] text-[#2f5d3a]",
  warning: "border-[#d6c7a1] bg-[#f7f1e4] text-[#7a5b20]",
  danger: "border-[#d4b5b5] bg-[#f7ecec] text-[#7a3030]",
  accent: "border-accent/20 bg-[#e8eef5] text-accent",
};

export function StatusBadge({
  label,
  tone = "neutral",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex rounded-sm border px-2 py-0.5 text-xs font-medium ${toneClassName[tone]}`}
    >
      {label}
    </span>
  );
}

export function effectStatusTone(
  status: string,
): NonNullable<StatusBadgeProps["tone"]> {
  if (status === "现行有效") return "success";
  if (status === "已废止") return "danger";
  if (status === "待核验" || status.includes("待")) return "warning";
  return "neutral";
}

export function processStatusTone(
  status: string,
): NonNullable<StatusBadgeProps["tone"]> {
  if (status === "已完成" || status === "已启用") return "success";
  if (status === "待核验" || status === "待完善") return "warning";
  if (status.includes("历史") || status.includes("废止")) return "danger";
  return "neutral";
}

export function riskLevelTone(
  level: string,
): NonNullable<StatusBadgeProps["tone"]> {
  if (level === "较高") return "danger";
  if (level === "不确定") return "warning";
  return "neutral";
}
