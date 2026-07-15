import type { ReviewProcessStep } from "@/data/review-demo";

type ReviewProcessProps = {
  steps: readonly ReviewProcessStep[];
};

export function ReviewProcess({ steps }: ReviewProcessProps) {
  return (
    <section
      aria-label="审查流程"
      className="border-b border-border bg-[#f7f9fb] px-4 py-4 sm:px-6"
    >
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => (
          <li
            key={step.id}
            className="flex items-center gap-3 rounded-sm border border-border bg-surface px-3 py-2.5"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-accent text-xs font-medium text-white">
              {index + 1}
            </span>
            <span className="text-sm text-foreground">{step.label}</span>
            <span className="ml-auto hidden text-xs text-muted sm:inline">
              演示
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
