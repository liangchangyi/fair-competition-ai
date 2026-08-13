import type { EmbeddingGenerationStats } from "@/types/embedding-generation";

type EmbeddingStatusSummaryProps = {
  stats: EmbeddingGenerationStats;
};

export function EmbeddingStatusSummary({ stats }: EmbeddingStatusSummaryProps) {
  const items = [
    { label: "总切片数", value: stats.total },
    { label: "等待生成", value: stats.pending },
    { label: "正在处理", value: stats.processing },
    { label: "已完成", value: stats.completed },
    { label: "失败", value: stats.failed },
  ];

  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-sm border border-border bg-surface px-4 py-3"
        >
          <dt className="text-xs text-muted">{item.label}</dt>
          <dd className="mt-1 text-2xl font-semibold text-accent">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
