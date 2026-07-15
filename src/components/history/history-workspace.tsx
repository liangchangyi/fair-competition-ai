"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  DEMO_HISTORY_RECORDS,
  HISTORY_PAGE_HINT,
  HISTORY_STATS,
} from "@/data/history-demo";
import type { HistorySortOption, OverallRisk } from "@/types/history";
import { HistoryCardList } from "./history-card-list";
import { HistoryDetailPanel } from "./history-detail-panel";
import { HistoryEmptyState } from "./history-empty-state";
import { HistoryStats } from "./history-stats";
import {
  HistoryToolbar,
  type HistoryToolbarState,
} from "./history-toolbar";
import { HistoryTable } from "./history-table";

const INITIAL_TOOLBAR: HistoryToolbarState = {
  search: "",
  status: "",
  risk: "",
  policyType: "",
  sort: "created-desc",
};

const RISK_RANK: Record<OverallRisk, number> = {
  较高: 5,
  不确定: 4,
  较低: 3,
  分析中: 2,
  未生成: 1,
};

export function HistoryWorkspace() {
  const [toolbar, setToolbar] = useState<HistoryToolbarState>(INITIAL_TOOLBAR);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rerunMessage, setRerunMessage] = useState("");

  const filteredRecords = useMemo(() => {
    const query = toolbar.search.trim().toLowerCase();

    const filtered = DEMO_HISTORY_RECORDS.filter((record) => {
      const matchesSearch =
        query.length === 0 ||
        record.taskId.toLowerCase().includes(query) ||
        record.policyName.toLowerCase().includes(query) ||
        record.authority.toLowerCase().includes(query);
      const matchesStatus =
        !toolbar.status || record.status === toolbar.status;
      const matchesRisk = !toolbar.risk || record.overallRisk === toolbar.risk;
      const matchesType =
        !toolbar.policyType || record.policyType === toolbar.policyType;
      return matchesSearch && matchesStatus && matchesRisk && matchesType;
    });

    return sortRecords(filtered, toolbar.sort);
  }, [toolbar]);

  const selectedRecord = selectedId
    ? DEMO_HISTORY_RECORDS.find((record) => record.id === selectedId)
    : undefined;

  function handleRerun(id: string) {
    const record = DEMO_HISTORY_RECORDS.find((item) => item.id === id);
    setRerunMessage(
      record
        ? `已收到重新审查请求（演示）：${record.taskId}。当前未接入后端，不会真正重新执行审查。`
        : "已收到重新审查请求（演示）。当前未接入后端。",
    );
  }

  function handleClearFilters() {
    setToolbar(INITIAL_TOOLBAR);
    setSelectedId(null);
    setRerunMessage("");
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
              查看、筛选和复核历史政策措施初步审查任务
            </p>
            <p role="note" className="mt-2 text-xs leading-6 text-muted">
              {HISTORY_PAGE_HINT}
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
        <HistoryStats stats={HISTORY_STATS} />

        <HistoryToolbar value={toolbar} onChange={setToolbar} />

        {rerunMessage ? (
          <p
            role="status"
            className="rounded-sm border border-border bg-[#e8eef5] px-3 py-2.5 text-sm text-accent"
          >
            {rerunMessage}
          </p>
        ) : null}

        {filteredRecords.length === 0 ? (
          <HistoryEmptyState onClear={handleClearFilters} />
        ) : (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
            <section className="rounded-sm border border-border bg-surface px-3 py-4 sm:px-4">
              <HistoryTable
                records={filteredRecords}
                onViewDetail={setSelectedId}
                onRerun={handleRerun}
              />
              <HistoryCardList
                records={filteredRecords}
                onViewDetail={setSelectedId}
                onRerun={handleRerun}
              />
            </section>

            {selectedRecord ? (
              <HistoryDetailPanel
                record={selectedRecord}
                onClose={() => setSelectedId(null)}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function sortRecords(
  records: readonly (typeof DEMO_HISTORY_RECORDS)[number][],
  sort: HistorySortOption,
) {
  const next = [...records];

  if (sort === "created-asc") {
    next.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return next;
  }

  if (sort === "risk-desc") {
    next.sort(
      (a, b) => RISK_RANK[b.overallRisk] - RISK_RANK[a.overallRisk],
    );
    return next;
  }

  next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return next;
}
