import { CitationCard } from "@/components/shared/citation-card";
import {
  DEMO_CONCLUSION,
  DEMO_EXCEPTION_ANALYSIS,
  DEMO_MISSING_FACTS,
  DEMO_POLICY_OVERVIEW,
  DEMO_REVIEW_CITATIONS,
  DEMO_REVIEW_DISCLAIMER,
  DEMO_REVIEW_SUMMARY,
  DEMO_RISK_CLAUSE,
  DEMO_SCOPE,
  DEMO_SUGGESTIONS,
} from "@/data/review-demo";
import { MissingFactsList } from "./missing-facts-list";
import { ReviewSection } from "./review-section";
import { ReviewSummary } from "./review-summary";
import { RiskClauseCard } from "./risk-clause-card";

export function ReviewResult() {
  const overviewItems = [
    { label: "制定主体", value: DEMO_POLICY_OVERVIEW.authority },
    { label: "政策目的", value: DEMO_POLICY_OVERVIEW.purpose },
    { label: "主要受益对象", value: DEMO_POLICY_OVERVIEW.beneficiaries },
    { label: "政策工具", value: DEMO_POLICY_OVERVIEW.instrument },
    { label: "实施期限", value: DEMO_POLICY_OVERVIEW.duration },
  ] as const;

  return (
    <div className="space-y-4">
      <p
        role="note"
        className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
      >
        当前结果为静态界面演示，不是本次任务的真实AI审查结果。
      </p>

      <ReviewSummary
        stats={DEMO_REVIEW_SUMMARY}
        disclaimer={DEMO_REVIEW_DISCLAIMER}
      />

      <ReviewSection title="一、审查范围">
        <p className="text-sm leading-7 text-foreground">{DEMO_SCOPE.content}</p>
        <span className="mt-3 inline-flex rounded-sm bg-accent px-2.5 py-1 text-xs font-medium text-white">
          {DEMO_SCOPE.status}
        </span>
      </ReviewSection>

      <ReviewSection title="二、政策概要">
        <dl className="grid gap-3 sm:grid-cols-2">
          {overviewItems.map((item) => (
            <div
              key={item.label}
              className="rounded-sm border border-border bg-background px-3 py-3"
            >
              <dt className="text-xs text-muted">{item.label}</dt>
              <dd className="mt-1 text-sm leading-6 text-foreground">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </ReviewSection>

      <ReviewSection title="三、风险条款">
        <RiskClauseCard clause={DEMO_RISK_CLAUSE} />
      </ReviewSection>

      <ReviewSection title="四、例外规定分析">
        <p className="text-sm leading-7 text-foreground">
          {DEMO_EXCEPTION_ANALYSIS.content}
        </p>
        <span className="mt-3 inline-flex rounded-sm border border-border bg-[#f7f9fb] px-2.5 py-1 text-xs text-muted">
          {DEMO_EXCEPTION_ANALYSIS.status}
        </span>
      </ReviewSection>

      <ReviewSection title="五、需要补充的事实">
        <MissingFactsList facts={DEMO_MISSING_FACTS} />
      </ReviewSection>

      <ReviewSection title="六、修改建议">
        <ol className="space-y-3">
          {DEMO_SUGGESTIONS.map((suggestion, index) => (
            <li
              key={suggestion}
              className="flex gap-3 rounded-sm border border-border bg-background px-3 py-3 text-sm leading-7 text-foreground"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-border text-xs text-accent">
                {index + 1}
              </span>
              <span>{suggestion}</span>
            </li>
          ))}
        </ol>
      </ReviewSection>

      <ReviewSection title="七、引用依据">
        <div className="grid gap-3 md:grid-cols-2">
          {DEMO_REVIEW_CITATIONS.map((citation) => (
            <CitationCard key={citation.id} citation={citation} />
          ))}
        </div>
      </ReviewSection>

      <ReviewSection title="八、初步结论">
        <p className="text-sm leading-7 text-foreground">{DEMO_CONCLUSION}</p>
      </ReviewSection>
    </div>
  );
}
