"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  HISTORY_RANGE_LABELS,
  HISTORY_RANGE_OPTIONS,
  HISTORY_RISK_LEVEL_LABELS,
  HISTORY_RISK_LEVEL_OPTIONS,
  HISTORY_SEARCH_MAX_LENGTH,
  HISTORY_SORT_LABELS,
  HISTORY_SORT_OPTIONS,
  buildHistoryListHref,
  type HistoryListFilters,
} from "@/lib/history/filter-params";
import {
  HUMAN_REVIEW_STATUS_LABELS,
  HUMAN_REVIEW_STATUS_OPTIONS,
} from "@/types/human-review";

type HistoryToolbarProps = {
  filters: HistoryListFilters;
  totalCount: number;
};

const selectClassName =
  "w-full rounded-sm border border-border bg-background px-2.5 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function HistoryToolbar({ filters, totalCount }: HistoryToolbarProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function navigate(next: HistoryListFilters) {
    startTransition(() => {
      router.push(buildHistoryListHref(next));
    });
  }

  function updateFilters(patch: Partial<HistoryListFilters>) {
    navigate({
      ...filters,
      ...patch,
      page: 1,
    });
  }

  function handleClear() {
    startTransition(() => {
      router.push("/history");
    });
  }

  const hasActiveFilters =
    filters.q.trim().length > 0 ||
    Boolean(filters.reviewStatus) ||
    Boolean(filters.riskLevel) ||
    Boolean(filters.range) ||
    filters.sort !== "newest" ||
    filters.page > 1;

  return (
    <div className="space-y-3 rounded-sm border border-border bg-surface px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          共 {totalCount} 条审查记录
          {isPending ? <span className="ml-2 text-xs">更新中…</span> : null}
        </p>
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={handleClear}
            className="rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            清除筛选
          </button>
        ) : null}
      </div>

      <DebouncedSearchInput
        key={filters.q}
        initialValue={filters.q}
        onCommit={(q) => {
          if (q === filters.q) return;
          updateFilters({ q });
        }}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FilterSelect
          id="history-review-status"
          label="人工复核状态"
          value={filters.reviewStatus}
          onChange={(reviewStatus) =>
            updateFilters({
              reviewStatus: reviewStatus as HistoryListFilters["reviewStatus"],
            })
          }
          options={[
            { value: "", label: "全部" },
            ...HUMAN_REVIEW_STATUS_OPTIONS.map((status) => ({
              value: status,
              label: HUMAN_REVIEW_STATUS_LABELS[status],
            })),
          ]}
        />
        <FilterSelect
          id="history-risk-level"
          label="总体风险等级"
          value={filters.riskLevel}
          onChange={(riskLevel) =>
            updateFilters({
              riskLevel: riskLevel as HistoryListFilters["riskLevel"],
            })
          }
          options={[
            { value: "", label: "全部" },
            ...HISTORY_RISK_LEVEL_OPTIONS.map((level) => ({
              value: level,
              label: HISTORY_RISK_LEVEL_LABELS[level],
            })),
          ]}
        />
        <FilterSelect
          id="history-range"
          label="审查时间"
          value={filters.range}
          onChange={(range) =>
            updateFilters({
              range: range as HistoryListFilters["range"],
            })
          }
          options={[
            { value: "", label: "全部时间" },
            ...HISTORY_RANGE_OPTIONS.map((range) => ({
              value: range,
              label: HISTORY_RANGE_LABELS[range],
            })),
          ]}
        />
        <FilterSelect
          id="history-sort"
          label="排序"
          value={filters.sort}
          onChange={(sort) =>
            updateFilters({
              sort: sort as HistoryListFilters["sort"],
            })
          }
          options={HISTORY_SORT_OPTIONS.map((sort) => ({
            value: sort,
            label: HISTORY_SORT_LABELS[sort],
          }))}
        />
      </div>
    </div>
  );
}

function DebouncedSearchInput({
  initialValue,
  onCommit,
}: {
  initialValue: string;
  onCommit: (q: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function handleChange(next: string) {
    const clipped = next.slice(0, HISTORY_SEARCH_MAX_LENGTH);
    setValue(clipped);
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      onCommit(clipped.trim().slice(0, HISTORY_SEARCH_MAX_LENGTH));
    }, 300);
  }

  return (
    <div>
      <label htmlFor="history-search" className="sr-only">
        搜索审查记录
      </label>
      <input
        id="history-search"
        type="search"
        value={value}
        maxLength={HISTORY_SEARCH_MAX_LENGTH}
        onChange={(event) => handleChange(event.target.value)}
        placeholder="搜索政策名称或发文机关"
        className="w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />
    </div>
  );
}

type FilterSelectProps = {
  id: string;
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
};

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: FilterSelectProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs text-muted">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={selectClassName}
      >
        {options.map((option) => (
          <option key={option.value || option.label} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
