import type { HistoryRecord } from "@/types/history";
import { HistoryStatusBadge } from "./history-status-badge";
import { RiskLevelBadge } from "./risk-level-badge";

type HistoryTableProps = {
  records: readonly HistoryRecord[];
  onViewDetail: (id: string) => void;
  onRerun: (id: string) => void;
};

export function HistoryTable({
  records,
  onViewDetail,
  onRerun,
}: HistoryTableProps) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[880px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th className="px-3 py-3 font-medium">任务编号</th>
            <th className="px-3 py-3 font-medium">政策名称</th>
            <th className="px-3 py-3 font-medium">制定主体</th>
            <th className="px-3 py-3 font-medium">政策类型</th>
            <th className="px-3 py-3 font-medium">创建时间</th>
            <th className="px-3 py-3 font-medium">审查状态</th>
            <th className="px-3 py-3 font-medium">综合风险</th>
            <th className="px-3 py-3 font-medium">风险条款</th>
            <th className="px-3 py-3 font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.id} className="border-b border-border align-top">
              <td className="px-3 py-3 font-medium text-accent">
                {record.taskId}
              </td>
              <td className="px-3 py-3 text-foreground">{record.policyName}</td>
              <td className="px-3 py-3 text-muted">{record.authority}</td>
              <td className="px-3 py-3 text-muted">{record.policyType}</td>
              <td className="px-3 py-3 text-muted">{record.createdAt}</td>
              <td className="px-3 py-3">
                <HistoryStatusBadge status={record.status} />
              </td>
              <td className="px-3 py-3">
                <RiskLevelBadge risk={record.overallRisk} />
              </td>
              <td className="px-3 py-3 text-muted">
                {record.riskClauseCount}项
              </td>
              <td className="px-3 py-3">
                <div className="flex flex-col gap-2">
                  <ActionButton onClick={() => onViewDetail(record.id)}>
                    查看详情
                  </ActionButton>
                  <ActionButton onClick={() => onRerun(record.id)}>
                    重新审查
                  </ActionButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActionButton({
  children,
  onClick,
}: {
  children: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {children}
    </button>
  );
}
