import type { ReviewSummaryStats } from "@/data/review-demo";

type ReviewSummaryProps = {
  stats: ReviewSummaryStats;
  disclaimer: string;
};

export function ReviewSummary({ stats, disclaimer }: ReviewSummaryProps) {
  const items = [
    { label: "综合风险", value: stats.overallRisk },
    { label: "识别风险条款", value: `${stats.riskClauseCount}项` },
    { label: "需要补充事实", value: `${stats.missingFactCount}项` },
    { label: "引用依据", value: `${stats.citationCount}项` },
  ] as const;

  return (
    <section className="rounded-sm border border-border bg-surface px-4 py-4">
      <h2 className="text-sm font-semibold tracking-wide text-foreground">
        审查状态摘要
      </h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-sm border border-border bg-background px-3 py-3"
          >
            <dt className="text-xs text-muted">{item.label}</dt>
            <dd className="mt-1 text-base font-semibold text-accent">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      <p
        role="note"
        className="mt-4 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
      >
        {disclaimer}
      </p>
    </section>
  );
}
