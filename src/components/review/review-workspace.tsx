import { REVIEW_PROCESS_STEPS } from "@/data/review-demo";
import { PolicyInputForm } from "./policy-input-form";
import { ReviewProcess } from "./review-process";
import { ReviewResult } from "./review-result";

export function ReviewWorkspace() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
        <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
          政策审查
        </h1>
        <p className="mt-1 text-sm leading-6 text-muted">
          粘贴政策措施文本，生成初步公平竞争风险分析
        </p>
      </header>

      <ReviewProcess steps={REVIEW_PROCESS_STEPS} />

      <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[minmax(280px,380px)_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto lg:h-full">
          <PolicyInputForm />
        </div>

        <section
          aria-label="审查结果"
          className="min-h-0 overflow-y-auto bg-background px-4 py-4 sm:px-6"
        >
          <ReviewResult />
        </section>
      </div>
    </div>
  );
}
