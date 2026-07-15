import type { HistoryRecord } from "@/types/history";
import { HistoryStatusBadge } from "./history-status-badge";
import { RiskLevelBadge } from "./risk-level-badge";

type HistoryCardListProps = {
  records: readonly HistoryRecord[];
  onViewDetail: (id: string) => void;
  onRerun: (id: string) => void;
};

export function HistoryCardList({
  records,
  onViewDetail,
  onRerun,
}: HistoryCardListProps) {
  return (
    <ul className="grid gap-3 md:hidden">
      {records.map((record) => (
        <li
          key={record.id}
          className="rounded-sm border border-border bg-background px-4 py-4"
        >
          <p className="text-xs font-medium text-accent">{record.taskId}</p>
          <p className="mt-1 text-sm font-medium text-foreground">
            {record.policyName}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <HistoryStatusBadge status={record.status} />
            <RiskLevelBadge risk={record.overallRisk} />
          </div>
          <dl className="mt-3 space-y-1 text-xs leading-6 text-muted">
            <div>制定主体：{record.authority}</div>
            <div>政策类型：{record.policyType}</div>
            <div>创建时间：{record.createdAt}</div>
            <div>风险条款：{record.riskClauseCount}项</div>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onViewDetail(record.id)}
              className="rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              查看详情
            </button>
            <button
              type="button"
              onClick={() => onRerun(record.id)}
              className="rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              重新审查
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
