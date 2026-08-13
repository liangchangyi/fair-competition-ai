type SettingsStatusBadgeProps = {
  label: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "accent";
};

const toneClassName: Record<
  NonNullable<SettingsStatusBadgeProps["tone"]>,
  string
> = {
  neutral: "border-border bg-background text-muted",
  success: "border-[#b7c9b5] bg-[#eef5ee] text-[#2f5d3a]",
  warning: "border-[#d6c7a1] bg-[#f7f1e4] text-[#7a5b20]",
  danger: "border-[#d4b5b5] bg-[#f7ecec] text-[#7a3030]",
  accent: "border-accent/20 bg-[#e8eef5] text-accent",
};

export function SettingsStatusBadge({
  label,
  tone = "neutral",
}: SettingsStatusBadgeProps) {
  return (
    <span
      className={`inline-flex rounded-sm border px-2 py-0.5 text-xs font-medium ${toneClassName[tone]}`}
    >
      {label}
    </span>
  );
}

export function serviceStatusTone(
  status: string,
): NonNullable<SettingsStatusBadgeProps["tone"]> {
  if (status === "正常" || status === "已连接") return "success";
  if (status === "正在检查") return "accent";
  if (status === "未连接" || status === "未配置") return "warning";
  return "neutral";
}
