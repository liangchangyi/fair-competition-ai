import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HistoryWorkspace } from "@/components/history/history-workspace";
import { parseHistoryListFilters } from "@/lib/history/filter-params";
import { getCurrentUserReviewHistory } from "@/lib/history/queries";

export const metadata: Metadata = {
  title: "审查记录｜公平竞争审查AI",
  description: "查看历史政策审查任务和结果",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HistoryPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const filters = parseHistoryListFilters(params);
  const history = await getCurrentUserReviewHistory(filters);

  if (history.unauthenticated) {
    redirect("/login");
  }

  const hasAnyRecords = history.stats.some(
    (stat) => stat.id === "all" && stat.count > 0,
  );

  return (
    <HistoryWorkspace
      records={history.records}
      totalCount={history.totalCount}
      page={history.page}
      pageSize={history.pageSize}
      filters={history.filters}
      stats={history.stats}
      queryError={history.queryError}
      queryErrorCode={history.queryErrorCode}
      resultsError={history.resultsError}
      hasAnyRecords={hasAnyRecords}
    />
  );
}
