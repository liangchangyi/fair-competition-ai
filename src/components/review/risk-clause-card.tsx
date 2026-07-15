import type { RiskClause } from "@/data/review-demo";

type RiskClauseCardProps = {
  clause: RiskClause;
};

export function RiskClauseCard({ clause }: RiskClauseCardProps) {
  return (
    <article className="rounded-sm border border-border bg-background px-4 py-4">
      <div className="space-y-4">
        <div>
          <h3 className="text-xs font-medium tracking-wide text-muted">
            政策原文
          </h3>
          <p className="mt-2 rounded-sm border border-border bg-surface px-3 py-3 text-sm leading-7 text-foreground">
            {clause.originalText}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="rounded-sm bg-accent px-2.5 py-1 text-xs font-medium text-white">
            风险等级：{clause.riskLevel}
          </span>
          <span className="rounded-sm border border-border px-2.5 py-1 text-xs text-muted">
            对应审查类别：{clause.reviewCategory}
          </span>
        </div>

        <div>
          <h3 className="text-xs font-medium tracking-wide text-muted">
            风险类型
          </h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {clause.riskTypes.map((type) => (
              <li
                key={type}
                className="rounded-sm border border-border bg-surface px-2.5 py-1 text-xs text-accent"
              >
                {type}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-medium tracking-wide text-muted">
            初步分析
          </h3>
          <p className="mt-2 text-sm leading-7 text-foreground">
            {clause.analysis}
          </p>
        </div>

        <div className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-3">
          <h3 className="text-xs font-medium tracking-wide text-muted">
            审慎提示
          </h3>
          <p className="mt-2 text-sm leading-7 text-muted">{clause.caution}</p>
        </div>
      </div>
    </article>
  );
}
