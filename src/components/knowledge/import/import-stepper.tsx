type ImportStepperProps = {
  currentStep: 1 | 2 | 3 | 4;
};

const STEPS = [
  { id: 1, label: "选择目标文档" },
  { id: 2, label: "选择本地文件" },
  { id: 3, label: "检查解析结果" },
  { id: 4, label: "预览文本切片" },
] as const;

export function ImportStepper({ currentStep }: ImportStepperProps) {
  return (
    <ol className="grid gap-2 sm:grid-cols-4">
      {STEPS.map((step) => {
        const active = step.id === currentStep;
        const done = step.id < currentStep;
        return (
          <li
            key={step.id}
            className={[
              "rounded-sm border px-3 py-2.5 text-sm",
              active
                ? "border-accent bg-[#e8eef5] text-accent"
                : done
                  ? "border-border bg-surface text-foreground"
                  : "border-border bg-background text-muted",
            ].join(" ")}
          >
            <span className="text-xs">步骤 {step.id}</span>
            <p className="mt-1 font-medium">{step.label}</p>
          </li>
        );
      })}
    </ol>
  );
}
