import type { RegulationItem } from "@/types/knowledge";
import {
  StatusBadge,
  effectStatusTone,
  processStatusTone,
} from "./status-badge";

type RegulationTableProps = {
  items: readonly RegulationItem[];
  onViewDetail: (id: string) => void;
};

export function RegulationTable({
  items,
  onViewDetail,
}: RegulationTableProps) {
  if (items.length === 0) {
    return <EmptyState message="未找到符合条件的现行规范。" />;
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="px-3 py-3 font-medium">文件名称</th>
              <th className="px-3 py-3 font-medium">文件类型</th>
              <th className="px-3 py-3 font-medium">制定机关</th>
              <th className="px-3 py-3 font-medium">效力状态</th>
              <th className="px-3 py-3 font-medium">生效日期</th>
              <th className="px-3 py-3 font-medium">条文数量</th>
              <th className="px-3 py-3 font-medium">处理状态</th>
              <th className="px-3 py-3 font-medium">来源</th>
              <th className="px-3 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-border align-top">
                <td className="px-3 py-3 text-foreground">{item.name}</td>
                <td className="px-3 py-3 text-muted">{item.fileType}</td>
                <td className="px-3 py-3 text-muted">{item.authority}</td>
                <td className="px-3 py-3">
                  <StatusBadge
                    label={item.effectStatus}
                    tone={effectStatusTone(item.effectStatus)}
                  />
                </td>
                <td className="px-3 py-3 text-muted">{item.effectiveDate}</td>
                <td className="px-3 py-3 text-muted">{item.articleCount}</td>
                <td className="px-3 py-3">
                  <StatusBadge
                    label={item.processStatus}
                    tone={processStatusTone(item.processStatus)}
                  />
                </td>
                <td className="px-3 py-3 text-muted">{item.source}</td>
                <td className="px-3 py-3">
                  <DetailButton onClick={() => onViewDetail(item.id)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-3 md:hidden">
        {items.map((item) => (
          <li
            key={item.id}
            className="rounded-sm border border-border bg-background px-4 py-4"
          >
            <p className="text-sm font-medium text-foreground">{item.name}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <StatusBadge
                label={item.effectStatus}
                tone={effectStatusTone(item.effectStatus)}
              />
              <StatusBadge
                label={item.processStatus}
                tone={processStatusTone(item.processStatus)}
              />
            </div>
            <dl className="mt-3 space-y-1 text-xs leading-6 text-muted">
              <div>文件类型：{item.fileType}</div>
              <div>制定机关：{item.authority}</div>
              <div>生效日期：{item.effectiveDate}</div>
              <div>条文数量：{item.articleCount}</div>
              <div>来源：{item.source}</div>
            </dl>
            <div className="mt-3">
              <DetailButton onClick={() => onViewDetail(item.id)} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function DetailButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      查看详情
    </button>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <p className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-sm text-muted">
      {message}
    </p>
  );
}
