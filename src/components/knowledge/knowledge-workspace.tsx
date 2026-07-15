"use client";

import { useMemo, useState } from "react";
import {
  DEMO_CASES,
  DEMO_REGULATIONS,
  DEMO_RULES,
  KNOWLEDGE_PAGE_HINT,
  KNOWLEDGE_STATS,
} from "@/data/knowledge-demo";
import type { KnowledgeTab } from "@/types/knowledge";
import { CaseTable } from "./case-table";
import { CreateRuleDialog } from "./create-rule-dialog";
import { KnowledgeDetailPanel } from "./knowledge-detail-panel";
import { KnowledgeStats } from "./knowledge-stats";
import { KnowledgeTabs } from "./knowledge-tabs";
import {
  KnowledgeToolbar,
  type KnowledgeFilters,
} from "./knowledge-toolbar";
import { RegulationTable } from "./regulation-table";
import { RuleTable } from "./rule-table";
import { UploadKnowledgeDialog } from "./upload-knowledge-dialog";

const INITIAL_FILTERS: KnowledgeFilters = {
  effectStatus: "",
  fileType: "",
  processStatus: "",
  policyType: "",
  riskType: "",
  result: "",
  category: "",
  riskLevel: "",
  ruleStatus: "",
};

type DetailState =
  | { kind: "regulation"; id: string }
  | { kind: "case"; id: string }
  | { kind: "rule"; id: string }
  | null;

export function KnowledgeWorkspace() {
  const [activeTab, setActiveTab] = useState<KnowledgeTab>("regulations");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<KnowledgeFilters>(INITIAL_FILTERS);
  const [detail, setDetail] = useState<DetailState>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [createRuleOpen, setCreateRuleOpen] = useState(false);

  const filterOptions = useMemo(
    () => ({
      effectStatuses: unique(DEMO_REGULATIONS.map((item) => item.effectStatus)),
      fileTypes: unique(DEMO_REGULATIONS.map((item) => item.fileType)),
      processStatuses: unique(DEMO_REGULATIONS.map((item) => item.processStatus)),
      policyTypes: unique(DEMO_CASES.map((item) => item.policyType)),
      riskTypes: unique(DEMO_CASES.map((item) => item.riskType)),
      results: unique(DEMO_CASES.map((item) => item.result)),
      categories: unique(DEMO_RULES.map((item) => item.category)),
      riskLevels: unique(DEMO_RULES.map((item) => item.defaultRiskLevel)),
      ruleStatuses: unique(DEMO_RULES.map((item) => item.status)),
    }),
    [],
  );

  const query = search.trim().toLowerCase();

  const filteredRegulations = useMemo(() => {
    return DEMO_REGULATIONS.filter((item) => {
      const matchesSearch =
        query.length === 0 ||
        item.name.toLowerCase().includes(query) ||
        item.authority.toLowerCase().includes(query) ||
        item.fileType.toLowerCase().includes(query);
      const matchesEffect =
        !filters.effectStatus || item.effectStatus === filters.effectStatus;
      const matchesType =
        !filters.fileType || item.fileType === filters.fileType;
      const matchesProcess =
        !filters.processStatus || item.processStatus === filters.processStatus;
      return matchesSearch && matchesEffect && matchesType && matchesProcess;
    });
  }, [filters.effectStatus, filters.fileType, filters.processStatus, query]);

  const filteredCases = useMemo(() => {
    return DEMO_CASES.filter((item) => {
      const matchesSearch =
        query.length === 0 ||
        item.name.toLowerCase().includes(query) ||
        item.riskType.toLowerCase().includes(query) ||
        item.policyType.toLowerCase().includes(query);
      const matchesPolicy =
        !filters.policyType || item.policyType === filters.policyType;
      const matchesRisk =
        !filters.riskType || item.riskType === filters.riskType;
      const matchesResult =
        !filters.result || item.result === filters.result;
      return matchesSearch && matchesPolicy && matchesRisk && matchesResult;
    });
  }, [filters.policyType, filters.result, filters.riskType, query]);

  const filteredRules = useMemo(() => {
    return DEMO_RULES.filter((item) => {
      const matchesSearch =
        query.length === 0 ||
        item.code.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query) ||
        item.keywords.some((keyword) =>
          keyword.toLowerCase().includes(query),
        );
      const matchesCategory =
        !filters.category || item.category === filters.category;
      const matchesLevel =
        !filters.riskLevel || item.defaultRiskLevel === filters.riskLevel;
      const matchesStatus =
        !filters.ruleStatus || item.status === filters.ruleStatus;
      return matchesSearch && matchesCategory && matchesLevel && matchesStatus;
    });
  }, [filters.category, filters.riskLevel, filters.ruleStatus, query]);

  function handleTabChange(tab: KnowledgeTab) {
    setActiveTab(tab);
    setDetail(null);
    setFilters(INITIAL_FILTERS);
    setSearch("");
  }

  function handleFilterChange(key: keyof KnowledgeFilters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  const selectedRegulation =
    detail?.kind === "regulation"
      ? DEMO_REGULATIONS.find((item) => item.id === detail.id)
      : undefined;
  const selectedCase =
    detail?.kind === "case"
      ? DEMO_CASES.find((item) => item.id === detail.id)
      : undefined;
  const selectedRule =
    detail?.kind === "rule"
      ? DEMO_RULES.find((item) => item.id === detail.id)
      : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
              知识库管理
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              管理公平竞争审查所需的现行规范、官方案例和人工整理的审查规则
            </p>
            <p
              role="note"
              className="mt-2 text-xs leading-6 text-muted"
            >
              {KNOWLEDGE_PAGE_HINT}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              上传知识文件
            </button>
            <button
              type="button"
              onClick={() => setCreateRuleOpen(true)}
              className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              新建审查规则
            </button>
          </div>
        </div>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6">
        <KnowledgeStats stats={KNOWLEDGE_STATS} />

        <KnowledgeTabs activeTab={activeTab} onChange={handleTabChange} />

        <KnowledgeToolbar
          activeTab={activeTab}
          search={search}
          filters={filters}
          onSearchChange={setSearch}
          onFilterChange={handleFilterChange}
          filterOptions={filterOptions}
        />

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
          <section className="rounded-sm border border-border bg-surface px-3 py-4 sm:px-4">
            {activeTab === "regulations" ? (
              <RegulationTable
                items={filteredRegulations}
                onViewDetail={(id) => setDetail({ kind: "regulation", id })}
              />
            ) : null}
            {activeTab === "cases" ? (
              <>
                <CaseTable
                  items={filteredCases}
                  onViewDetail={(id) => setDetail({ kind: "case", id })}
                />
                <p
                  role="note"
                  className="mt-4 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
                >
                  以上案例均为界面演示数据，不是已经核验的真实案例。
                </p>
              </>
            ) : null}
            {activeTab === "rules" ? (
              <RuleTable
                items={filteredRules}
                onViewDetail={(id) => setDetail({ kind: "rule", id })}
              />
            ) : null}
          </section>

          {selectedRegulation ? (
            <KnowledgeDetailPanel
              kind="regulation"
              item={selectedRegulation}
              onClose={() => setDetail(null)}
            />
          ) : null}
          {selectedCase ? (
            <KnowledgeDetailPanel
              kind="case"
              item={selectedCase}
              onClose={() => setDetail(null)}
            />
          ) : null}
          {selectedRule ? (
            <KnowledgeDetailPanel
              kind="rule"
              item={selectedRule}
              onClose={() => setDetail(null)}
            />
          ) : null}
        </div>
      </div>

      <UploadKnowledgeDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
      />
      <CreateRuleDialog
        open={createRuleOpen}
        onClose={() => setCreateRuleOpen(false)}
      />
    </div>
  );
}

function unique(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values));
}
