import type { KnowledgeStat } from "@/types/knowledge";

type KnowledgeStatsProps = {
  stats: readonly KnowledgeStat[];
};

function unitForStat(label: string): string {
  if (label === "官方案例") return "个";
  if (label === "审查规则") return "条";
  return "份";
}

export function KnowledgeStats({ stats }: KnowledgeStatsProps) {
  return (
    <section aria-label="知识库统计" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => (
        <article
          key={stat.id}
          className="rounded-sm border border-border bg-surface px-4 py-4"
        >
          <p className="text-xs tracking-wide text-muted">{stat.label}</p>
          <p className="mt-2 font-serif text-2xl font-semibold text-accent">
            {stat.count}
            <span className="ml-1 text-sm font-sans font-normal text-muted">
              {unitForStat(stat.label)}
            </span>
          </p>
          <p className="mt-2 text-xs leading-5 text-muted">{stat.description}</p>
        </article>
      ))}
    </section>
  );
}
