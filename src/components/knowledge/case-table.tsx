import type { CaseItem } from "@/types/knowledge";
import { StatusBadge } from "./status-badge";

type CaseTableProps = {
  items: readonly CaseItem[];
  onViewDetail: (id: string) => void;
};

export function CaseTable({ items, onViewDetail }: CaseTableProps) {
  if (items.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-sm text-muted">
        未找到符合条件的官方案例。
      </p>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="px-3 py-3 font-medium">案例名称</th>
              <th className="px-3 py-3 font-medium">发布机关</th>
              <th className="px-3 py-3 font-medium">政策类型</th>
              <th className="px-3 py-3 font-medium">风险类型</th>
              <th className="px-3 py-3 font-medium">处理结果</th>
              <th className="px-3 py-3 font-medium">发布时间</th>
              <th className="px-3 py-3 font-medium">来源状态</th>
              <th className="px-3 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-border align-top">
                <td className="px-3 py-3 text-foreground">{item.name}</td>
                <td className="px-3 py-3 text-muted">{item.publisher}</td>
                <td className="px-3 py-3 text-muted">{item.policyType}</td>
                <td className="px-3 py-3">
                  <StatusBadge label={item.riskType} tone="accent" />
                </td>
                <td className="px-3 py-3 text-muted">{item.result}</td>
                <td className="px-3 py-3 text-muted">{item.publishedAt}</td>
                <td className="px-3 py-3 text-muted">{item.sourceStatus}</td>
                <td className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => onViewDetail(item.id)}
                    className="rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    查看详情
                  </button>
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
            <div className="mt-3">
              <StatusBadge label={item.riskType} tone="accent" />
            </div>
            <dl className="mt-3 space-y-1 text-xs leading-6 text-muted">
              <div>发布机关：{item.publisher}</div>
              <div>政策类型：{item.policyType}</div>
              <div>处理结果：{item.result}</div>
              <div>发布时间：{item.publishedAt}</div>
              <div>来源状态：{item.sourceStatus}</div>
            </dl>
            <button
              type="button"
              onClick={() => onViewDetail(item.id)}
              className="mt-3 rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              查看详情
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
