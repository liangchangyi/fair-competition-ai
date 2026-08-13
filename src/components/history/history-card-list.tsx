import Link from "next/link";
import type { HistoryRecord } from "@/types/history";
import { HumanReviewStatusBadge } from "./human-review-status-badge";
import { HistoryStatusBadge } from "./history-status-badge";
import { RiskLevelBadge } from "./risk-level-badge";

type HistoryCardListProps = {
  records: readonly HistoryRecord[];
};

function reviewActionLabel(record: HistoryRecord): "去复核" | "查看复核" {
  return record.detail.humanReviewStatus === "pending"
    ? "去复核"
    : "查看复核";
}

export function HistoryCardList({ records }: HistoryCardListProps) {
  return (
    <ul className="grid gap-3 md:hidden">
      {records.map((record) => {
        const detailHref = `/history/${record.id}`;
        const isCompleted = record.status === "已完成";
        const isFailed = record.status === "审查失败";
        const reviewLabel = reviewActionLabel(record);
        const isPrimaryReview =
          isCompleted && record.detail.humanReviewStatus === "pending";

        return (
          <li
            key={record.id}
            className="rounded-sm border border-border bg-background px-4 py-4"
          >
            <p className="text-xs font-medium text-accent">
              <Link
                href={detailHref}
                className="hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {record.taskId}
              </Link>
            </p>
            <p className="mt-1 text-sm font-medium text-foreground">
              <Link
                href={detailHref}
                className="hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {record.policyName}
              </Link>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <HistoryStatusBadge status={record.status} />
              <RiskLevelBadge risk={record.overallRisk} />
              {isCompleted ? (
                <HumanReviewStatusBadge
                  status={record.detail.humanReviewStatus}
                />
              ) : null}
            </div>
            <dl className="mt-3 space-y-1 text-xs leading-6 text-muted">
              <div>制定主体：{record.authority}</div>
              <div>政策类型：{record.policyType}</div>
              <div>创建时间：{record.createdAt}</div>
              <div>风险条款：{record.riskClauseCount}项</div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {isCompleted ? (
                <Link
                  href={detailHref}
                  className={
                    isPrimaryReview
                      ? "rounded-sm bg-accent px-2.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      : "rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  }
                >
                  {reviewLabel}
                </Link>
              ) : null}
              <Link
                href={detailHref}
                className="rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                查看详情
              </Link>
              {isFailed ? (
                <Link
                  href="/review"
                  className="rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  重新审查
                </Link>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
