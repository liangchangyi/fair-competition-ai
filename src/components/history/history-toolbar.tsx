import type {
  HistorySortOption,
  OverallRisk,
  PolicyType,
  ReviewStatus,
} from "@/types/history";

export type HistoryToolbarState = {
  search: string;
  status: ReviewStatus | "";
  risk: OverallRisk | "";
  policyType: PolicyType | "";
  sort: HistorySortOption;
};

type HistoryToolbarProps = {
  value: HistoryToolbarState;
  onChange: (next: HistoryToolbarState) => void;
};

const selectClassName =
  "w-full rounded-sm border border-border bg-background px-2.5 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function HistoryToolbar({ value, onChange }: HistoryToolbarProps) {
  return (
    <div className="space-y-3 rounded-sm border border-border bg-surface px-4 py-4">
      <div>
        <label htmlFor="history-search" className="sr-only">
          搜索审查记录
        </label>
        <input
          id="history-search"
          type="search"
          value={value.search}
          onChange={(event) =>
            onChange({ ...value, search: event.target.value })
          }
          placeholder="搜索政策名称、制定主体或任务编号"
          className="w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FilterSelect
          id="history-status"
          label="审查状态"
          value={value.status}
          onChange={(status) =>
            onChange({ ...value, status: status as ReviewStatus | "" })
          }
          options={[
            { value: "", label: "全部状态" },
            { value: "已完成", label: "已完成" },
            { value: "待补充资料", label: "待补充资料" },
            { value: "处理中", label: "处理中" },
            { value: "审查失败", label: "审查失败" },
          ]}
        />
        <FilterSelect
          id="history-risk"
          label="综合风险"
          value={value.risk}
          onChange={(risk) =>
            onChange({ ...value, risk: risk as OverallRisk | "" })
          }
          options={[
            { value: "", label: "全部风险" },
            { value: "较高", label: "较高" },
            { value: "不确定", label: "不确定" },
            { value: "较低", label: "较低" },
            { value: "分析中", label: "分析中" },
            { value: "未生成", label: "未生成" },
          ]}
        />
        <FilterSelect
          id="history-policy-type"
          label="政策类型"
          value={value.policyType}
          onChange={(policyType) =>
            onChange({ ...value, policyType: policyType as PolicyType | "" })
          }
          options={[
            { value: "", label: "全部类型" },
            { value: "财政奖励", label: "财政奖励" },
            { value: "政府采购", label: "政府采购" },
            { value: "招商引资", label: "招商引资" },
            { value: "行业管理", label: "行业管理" },
          ]}
        />
        <FilterSelect
          id="history-sort"
          label="排序"
          value={value.sort}
          onChange={(sort) =>
            onChange({ ...value, sort: sort as HistorySortOption })
          }
          options={[
            { value: "created-desc", label: "创建时间从新到旧" },
            { value: "created-asc", label: "创建时间从旧到新" },
            { value: "risk-desc", label: "风险从高到低" },
          ]}
        />
      </div>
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
