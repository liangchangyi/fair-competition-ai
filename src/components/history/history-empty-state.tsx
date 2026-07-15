type HistoryEmptyStateProps = {
  onClear: () => void;
};

export function HistoryEmptyState({ onClear }: HistoryEmptyStateProps) {
  return (
    <div className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-6 py-10 text-center">
      <h2 className="text-base font-semibold text-foreground">
        未找到符合条件的审查记录
      </h2>
      <p className="mt-2 text-sm leading-7 text-muted">
        请调整搜索关键词或筛选条件
      </p>
      <button
        type="button"
        onClick={onClear}
        className="mt-5 inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        清除筛选条件
      </button>
    </div>
  );
}
