type AuthMessageProps = {
  message: string;
  severity?: "error" | "warning" | "info" | "success";
  retryable?: boolean;
};

const severityStyles: Record<
  NonNullable<AuthMessageProps["severity"]>,
  string
> = {
  error:
    "rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]",
  warning:
    "rounded-sm border border-[#d9c89a] bg-[#faf4e8] px-3 py-2.5 text-sm text-[#6b4f1d]",
  info: "rounded-sm border border-[#b5c4d4] bg-[#eef3f8] px-3 py-2.5 text-sm text-[#2f4a66]",
  success:
    "rounded-sm border border-[#b7c9b5] bg-[#eef5ee] px-3 py-2.5 text-sm text-[#2f5d3a]",
};

const severityLabels: Record<
  NonNullable<AuthMessageProps["severity"]>,
  string
> = {
  error: "错误",
  warning: "提示",
  info: "说明",
  success: "成功",
};

export function AuthMessage({
  message,
  severity = "error",
  retryable = false,
}: AuthMessageProps) {
  return (
    <div
      role={severity === "error" ? "alert" : "status"}
      className={severityStyles[severity]}
    >
      <p>
        <span className="sr-only">{severityLabels[severity]}：</span>
        {message}
      </p>
      {retryable ? (
        <p className="mt-1 text-xs opacity-90">可稍后点击按钮重试。</p>
      ) : null}
    </div>
  );
}
