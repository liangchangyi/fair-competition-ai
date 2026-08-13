"use client";

import Link from "next/link";
import {
  buildHistoryListHref,
  type HistoryListFilters,
} from "@/lib/history/filter-params";

type Props = {
  filters: HistoryListFilters;
  totalCount: number;
  page: number;
  pageSize: number;
};

export function HistoryPagination({
  filters,
  totalCount,
  page,
  pageSize,
}: Props) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  if (totalCount === 0 || totalPages <= 1) {
    return null;
  }

  const prevHref =
    page > 1
      ? buildHistoryListHref({ ...filters, page: page - 1 })
      : null;
  const nextHref =
    page < totalPages
      ? buildHistoryListHref({ ...filters, page: page + 1 })
      : null;

  return (
    <nav
      aria-label="审查记录分页"
      className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
    >
      <p className="text-xs text-muted">
        第 {page} / {totalPages} 页
      </p>
      <div className="flex flex-wrap gap-2">
        {prevHref ? (
          <Link
            href={prevHref}
            className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            上一页
          </Link>
        ) : (
          <span className="inline-flex h-9 cursor-not-allowed items-center justify-center rounded-sm border border-border px-3 text-sm text-muted">
            上一页
          </span>
        )}
        {nextHref ? (
          <Link
            href={nextHref}
            className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            下一页
          </Link>
        ) : (
          <span className="inline-flex h-9 cursor-not-allowed items-center justify-center rounded-sm border border-border px-3 text-sm text-muted">
            下一页
          </span>
        )}
      </div>
    </nav>
  );
}
