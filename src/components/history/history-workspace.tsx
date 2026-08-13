"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { HistoryListFilters } from "@/lib/history/filter-params";
import type { HistoryRecord, HistoryStat } from "@/types/history";
import { HistoryCardList } from "./history-card-list";
import { HistoryEmptyState } from "./history-empty-state";
import { HistoryPagination } from "./history-pagination";
import { HistoryStats } from "./history-stats";
import { HistoryToolbar } from "./history-toolbar";
import { HistoryTable } from "./history-table";

type HistoryWorkspaceProps = {
  records: readonly HistoryRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
  filters: HistoryListFilters;
  stats: readonly HistoryStat[];
  queryError: string | null;
  queryErrorCode: string | null;
  resultsError: string | null;
  hasAnyRecords: boolean;
};

export function HistoryWorkspace({
  records,
  totalCount,
  page,
  pageSize,
  filters,
  stats,
  queryError,
  queryErrorCode,
  resultsError,
  hasAnyRecords,
}: HistoryWorkspaceProps) {
  const router = useRouter();

  function handleClearFilters() {
    router.push("/history");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
              审查记录
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              查看、筛选和复核历史政策措施初步审查任务。待复核记录请点击「去复核」。
            </p>
            <p role="note" className="mt-2 text-xs leading-6 text-muted">
              当前审查记录来自Supabase数据库，仅显示当前登录用户的数据。
            </p>
          </div>

          <Link
            href="/review"
            className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            新建政策审查
          </Link>
        </div>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6">
        {queryError ? (
          <div
            role="alert"
            className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-4"
          >
            <p className="text-sm text-[#7a3030]">{queryError}</p>
            {queryErrorCode ? (
              <p className="mt-1 text-xs text-[#7a3030]">
                安全错误代码：{queryErrorCode}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/review"
                className="inline-flex h-9 items-center justify-center rounded-sm bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                前往政策审查
              </Link>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-surface px-3 text-sm text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                刷新页面
              </button>
            </div>
          </div>
        ) : null}

        {resultsError && !queryError ? (
          <p
            role="status"
            className="rounded-sm border border-[#d6c7a1] bg-[#f7f1e4] px-3 py-2.5 text-sm text-[#7a5b20]"
          >
            {resultsError}
          </p>
        ) : null}

        {!queryError ? <HistoryStats stats={stats} /> : null}

        {!queryError ? (
          <HistoryToolbar filters={filters} totalCount={totalCount} />
        ) : null}

        {!queryError && !hasAnyRecords ? (
          <HistoryEmptyState variant="no-records" />
        ) : null}

        {!queryError && hasAnyRecords && totalCount === 0 ? (
          <HistoryEmptyState
            variant="filtered"
            onClear={handleClearFilters}
          />
        ) : null}

        {!queryError && records.length > 0 ? (
          <section className="rounded-sm border border-border bg-surface px-3 py-4 sm:px-4">
            <HistoryTable records={records} />
            <HistoryCardList records={records} />
            <HistoryPagination
              filters={filters}
              totalCount={totalCount}
              page={page}
              pageSize={pageSize}
            />
          </section>
        ) : null}
      </div>
    </div>
  );
}
