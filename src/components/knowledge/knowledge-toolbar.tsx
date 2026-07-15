import type { KnowledgeTab } from "@/types/knowledge";

export type KnowledgeFilters = {
  effectStatus: string;
  fileType: string;
  processStatus: string;
  policyType: string;
  riskType: string;
  result: string;
  category: string;
  riskLevel: string;
  ruleStatus: string;
};

type KnowledgeToolbarProps = {
  activeTab: KnowledgeTab;
  search: string;
  filters: KnowledgeFilters;
  onSearchChange: (value: string) => void;
  onFilterChange: (key: keyof KnowledgeFilters, value: string) => void;
  filterOptions: {
    effectStatuses: readonly string[];
    fileTypes: readonly string[];
    processStatuses: readonly string[];
    policyTypes: readonly string[];
    riskTypes: readonly string[];
    results: readonly string[];
    categories: readonly string[];
    riskLevels: readonly string[];
    ruleStatuses: readonly string[];
  };
};

const selectClassName =
  "rounded-sm border border-border bg-background px-2.5 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function KnowledgeToolbar({
  activeTab,
  search,
  filters,
  onSearchChange,
  onFilterChange,
  filterOptions,
}: KnowledgeToolbarProps) {
  return (
    <div className="space-y-3 rounded-sm border border-border bg-surface px-4 py-4">
      <div>
        <label htmlFor="knowledge-search" className="sr-only">
          搜索知识库
        </label>
        <input
          id="knowledge-search"
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="搜索文件名称、案例名称、规则编号或关键词"
          className="w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {activeTab === "regulations" ? (
          <>
            <FilterSelect
              id="filter-effect"
              label="效力状态"
              value={filters.effectStatus}
              options={filterOptions.effectStatuses}
              onChange={(value) => onFilterChange("effectStatus", value)}
            />
            <FilterSelect
              id="filter-file-type"
              label="文件类型"
              value={filters.fileType}
              options={filterOptions.fileTypes}
              onChange={(value) => onFilterChange("fileType", value)}
            />
            <FilterSelect
              id="filter-process"
              label="处理状态"
              value={filters.processStatus}
              options={filterOptions.processStatuses}
              onChange={(value) => onFilterChange("processStatus", value)}
            />
          </>
        ) : null}

        {activeTab === "cases" ? (
          <>
            <FilterSelect
              id="filter-policy-type"
              label="政策类型"
              value={filters.policyType}
              options={filterOptions.policyTypes}
              onChange={(value) => onFilterChange("policyType", value)}
            />
            <FilterSelect
              id="filter-case-risk"
              label="风险类型"
              value={filters.riskType}
              options={filterOptions.riskTypes}
              onChange={(value) => onFilterChange("riskType", value)}
            />
            <FilterSelect
              id="filter-result"
              label="处理结果"
              value={filters.result}
              options={filterOptions.results}
              onChange={(value) => onFilterChange("result", value)}
            />
          </>
        ) : null}

        {activeTab === "rules" ? (
          <>
            <FilterSelect
              id="filter-category"
              label="审查类别"
              value={filters.category}
              options={filterOptions.categories}
              onChange={(value) => onFilterChange("category", value)}
            />
            <FilterSelect
              id="filter-risk-level"
              label="风险等级"
              value={filters.riskLevel}
              options={filterOptions.riskLevels}
              onChange={(value) => onFilterChange("riskLevel", value)}
            />
            <FilterSelect
              id="filter-rule-status"
              label="启用状态"
              value={filters.ruleStatus}
              options={filterOptions.ruleStatuses}
              onChange={(value) => onFilterChange("ruleStatus", value)}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

type FilterSelectProps = {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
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
        className={`w-full ${selectClassName}`}
      >
        <option value="">全部</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}
