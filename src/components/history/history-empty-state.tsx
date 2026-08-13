import Link from "next/link";

type HistoryEmptyStateProps =
  | {
      variant: "no-records";
    }
  | {
      variant: "filtered";
      onClear: () => void;
    };

export function HistoryEmptyState(props: HistoryEmptyStateProps) {
  if (props.variant === "no-records") {
    return (
      <div className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-6 py-10 text-center">
        <h2 className="text-base font-semibold text-foreground">
          暂无审查记录
        </h2>
        <p className="mt-2 text-sm leading-7 text-muted">
          创建第一项政策审查任务后，记录将显示在这里
        </p>
        <Link
          href="/review"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          新建政策审查
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-6 py-10 text-center">
      <h2 className="text-base font-semibold text-foreground">
        没有找到符合条件的审查记录
      </h2>
      <p className="mt-2 text-sm leading-7 text-muted">
        请调整搜索关键词或筛选条件
      </p>
      <button
        type="button"
        onClick={props.onClear}
        className="mt-5 inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        清除筛选
      </button>
    </div>
  );
}
