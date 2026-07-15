import type { RuleItem } from "@/types/knowledge";
import {
  StatusBadge,
  processStatusTone,
  riskLevelTone,
} from "./status-badge";

type RuleTableProps = {
  items: readonly RuleItem[];
  onViewDetail: (id: string) => void;
};

export function RuleTable({ items, onViewDetail }: RuleTableProps) {
  if (items.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-sm text-muted">
        未找到符合条件的审查规则。
      </p>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="px-3 py-3 font-medium">规则编号</th>
              <th className="px-3 py-3 font-medium">规则名称</th>
              <th className="px-3 py-3 font-medium">审查类别</th>
              <th className="px-3 py-3 font-medium">风险类型</th>
              <th className="px-3 py-3 font-medium">默认风险等级</th>
              <th className="px-3 py-3 font-medium">关键词</th>
              <th className="px-3 py-3 font-medium">状态</th>
              <th className="px-3 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-border align-top">
                <td className="px-3 py-3 font-medium text-accent">{item.code}</td>
                <td className="px-3 py-3 text-foreground">{item.name}</td>
                <td className="px-3 py-3 text-muted">{item.category}</td>
                <td className="px-3 py-3 text-muted">{item.riskType}</td>
                <td className="px-3 py-3">
                  <StatusBadge
                    label={item.defaultRiskLevel}
                    tone={riskLevelTone(item.defaultRiskLevel)}
                  />
                </td>
                <td className="px-3 py-3 text-muted">
                  {item.keywords.join("、")}
                </td>
                <td className="px-3 py-3">
                  <StatusBadge
                    label={item.status}
                    tone={processStatusTone(item.status)}
                  />
                </td>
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
            <p className="text-xs font-medium text-accent">{item.code}</p>
            <p className="mt-1 text-sm font-medium text-foreground">
              {item.name}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <StatusBadge
                label={item.defaultRiskLevel}
                tone={riskLevelTone(item.defaultRiskLevel)}
              />
              <StatusBadge
                label={item.status}
                tone={processStatusTone(item.status)}
              />
            </div>
            <dl className="mt-3 space-y-1 text-xs leading-6 text-muted">
              <div>审查类别：{item.category}</div>
              <div>风险类型：{item.riskType}</div>
              <div>关键词：{item.keywords.join("、")}</div>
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
