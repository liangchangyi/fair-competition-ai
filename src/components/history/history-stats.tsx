import type { HistoryStat } from "@/types/history";

type HistoryStatsProps = {
  stats: readonly HistoryStat[];
};

export function HistoryStats({ stats }: HistoryStatsProps) {
  return (
    <section
      aria-label="审查记录统计"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {stats.map((stat) => (
        <article
          key={stat.id}
          className="rounded-sm border border-border bg-surface px-4 py-4"
        >
          <p className="text-xs tracking-wide text-muted">{stat.label}</p>
          <p className="mt-2 font-serif text-2xl font-semibold text-accent">
            {stat.count}
          </p>
          <p className="mt-2 text-xs leading-5 text-muted">{stat.description}</p>
        </article>
      ))}
    </section>
  );
}
