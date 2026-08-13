import Link from "next/link";
import type { HistoryRecord } from "@/types/history";
import { HumanReviewStatusBadge } from "./human-review-status-badge";
import { HistoryStatusBadge } from "./history-status-badge";
import { RiskLevelBadge } from "./risk-level-badge";

type HistoryTableProps = {
  records: readonly HistoryRecord[];
};

function reviewActionLabel(record: HistoryRecord): "去复核" | "查看复核" {
  return record.detail.humanReviewStatus === "pending"
    ? "去复核"
    : "查看复核";
}

export function HistoryTable({ records }: HistoryTableProps) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[1020px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th className="px-3 py-3 font-medium">任务编号</th>
            <th className="px-3 py-3 font-medium">政策名称</th>
            <th className="px-3 py-3 font-medium">制定主体</th>
            <th className="px-3 py-3 font-medium">政策类型</th>
            <th className="px-3 py-3 font-medium">创建时间</th>
            <th className="px-3 py-3 font-medium">审查状态</th>
            <th className="px-3 py-3 font-medium">人工复核</th>
            <th className="px-3 py-3 font-medium">综合风险</th>
            <th className="px-3 py-3 font-medium">风险条款</th>
            <th className="px-3 py-3 font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const detailHref = `/history/${record.id}`;
            const isCompleted = record.status === "已完成";
            const isFailed = record.status === "审查失败";
            const reviewLabel = reviewActionLabel(record);
            const isPrimaryReview =
              isCompleted && record.detail.humanReviewStatus === "pending";

            return (
              <tr key={record.id} className="border-b border-border align-top">
                <td className="px-3 py-3 font-medium text-accent">
                  <Link
                    href={detailHref}
                    className="hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {record.taskId}
                  </Link>
                </td>
                <td className="px-3 py-3 text-foreground">
                  <Link
                    href={detailHref}
                    className="hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {record.policyName}
                  </Link>
                </td>
                <td className="px-3 py-3 text-muted">{record.authority}</td>
                <td className="px-3 py-3 text-muted">{record.policyType}</td>
                <td className="px-3 py-3 text-muted">{record.createdAt}</td>
                <td className="px-3 py-3">
                  <HistoryStatusBadge status={record.status} />
                </td>
                <td className="px-3 py-3">
                  {isCompleted ? (
                    <HumanReviewStatusBadge
                      status={record.detail.humanReviewStatus}
                    />
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <RiskLevelBadge risk={record.overallRisk} />
                </td>
                <td className="px-3 py-3 text-muted">
                  {record.riskClauseCount}项
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-col gap-2">
                    {isCompleted ? (
                      <Link
                        href={detailHref}
                        className={
                          isPrimaryReview
                            ? "inline-flex items-center justify-center rounded-sm bg-accent px-2.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            : "inline-flex items-center justify-center rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        }
                      >
                        {reviewLabel}
                      </Link>
                    ) : null}
                    <Link
                      href={detailHref}
                      className="inline-flex items-center justify-center rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      查看详情
                    </Link>
                    {isFailed ? (
                      <Link
                        href="/review"
                        className="inline-flex items-center justify-center rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        重新审查
                      </Link>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
