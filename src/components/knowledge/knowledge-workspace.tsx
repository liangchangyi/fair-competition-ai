"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { KnowledgeQueryErrors } from "@/lib/knowledge/queries";
import type {
  CaseItem,
  KnowledgeStat,
  KnowledgeTab,
  RegulationItem,
  RuleItem,
} from "@/types/knowledge";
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

type KnowledgeWorkspaceProps = {
  documents: readonly RegulationItem[];
  cases: readonly CaseItem[];
  rules: readonly RuleItem[];
  errors: KnowledgeQueryErrors;
};

export function KnowledgeWorkspace({
  documents,
  cases,
  rules,
  errors,
}: KnowledgeWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<KnowledgeTab>("regulations");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<KnowledgeFilters>(INITIAL_FILTERS);
  const [detail, setDetail] = useState<DetailState>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [createRuleOpen, setCreateRuleOpen] = useState(false);

  const hasDemoUnverifiedCases = cases.some(
    (item) => item.sourceStatus === "演示数据，尚未核验",
  );

  const stats = useMemo<readonly KnowledgeStat[]>(() => {
    const pendingCount = documents.filter(
      (item) =>
        item.processStatus === "待处理" || item.processStatus === "待核验",
    ).length;

    return [
      {
        id: "regulations",
        label: "现行规范",
        count: documents.length,
        description: "法律、行政法规、规章及规范文件",
      },
      {
        id: "cases",
        label: "官方案例",
        count: cases.length,
        description: "公开通报与整改类案例资料",
      },
      {
        id: "rules",
        label: "审查规则",
        count: rules.length,
        description: "人工整理的结构化审查规则",
      },
      {
        id: "pending",
        label: "待处理文件",
        count: pendingCount,
        description: "待处理或待核验的规范文件",
      },
    ];
  }, [cases.length, documents, rules.length]);

  const filterOptions = useMemo(
    () => ({
      effectStatuses: unique(documents.map((item) => item.effectStatus)),
      fileTypes: unique(documents.map((item) => item.fileType)),
      processStatuses: unique(documents.map((item) => item.processStatus)),
      policyTypes: unique(cases.map((item) => item.policyType)),
      riskTypes: unique(cases.map((item) => item.riskType)),
      results: unique(cases.map((item) => item.result)),
      categories: unique(rules.map((item) => item.category)),
      riskLevels: unique(rules.map((item) => item.defaultRiskLevel)),
      ruleStatuses: unique(rules.map((item) => item.status)),
    }),
    [cases, documents, rules],
  );

  const query = search.trim().toLowerCase();

  const filteredRegulations = useMemo(() => {
    return documents.filter((item) => {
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
  }, [
    documents,
    filters.effectStatus,
    filters.fileType,
    filters.processStatus,
    query,
  ]);

  const filteredCases = useMemo(() => {
    return cases.filter((item) => {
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
  }, [cases, filters.policyType, filters.result, filters.riskType, query]);

  const filteredRules = useMemo(() => {
    return rules.filter((item) => {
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
  }, [filters.category, filters.riskLevel, filters.ruleStatus, query, rules]);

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
      ? documents.find((item) => item.id === detail.id)
      : undefined;
  const selectedCase =
    detail?.kind === "case"
      ? cases.find((item) => item.id === detail.id)
      : undefined;
  const selectedRule =
    detail?.kind === "rule"
      ? rules.find((item) => item.id === detail.id)
      : undefined;

  const errorMessages = [
    errors.documents,
    errors.cases,
    errors.rules,
  ].filter((message): message is string => Boolean(message));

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
            <p role="note" className="mt-2 text-xs leading-6 text-muted">
              当前列表数据来自Supabase数据库。
            </p>
            {hasDemoUnverifiedCases ? (
              <p
                role="note"
                className="mt-2 rounded-sm border border-dashed border-border bg-[#f7f1e4] px-3 py-2 text-xs leading-6 text-[#7a5b20]"
              >
                当前案例包含尚未核验的演示记录，不得直接作为真实法律依据。
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/knowledge/search"
              className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              语义检索
            </Link>
            <Link
              href="/knowledge/embeddings"
              className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              向量生成
            </Link>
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
        {errorMessages.length > 0 ? (
          <div
            role="alert"
            className="space-y-2 rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-3"
          >
            {errorMessages.map((message) => (
              <p key={message} className="text-sm leading-6 text-[#7a3030]">
                {message}
              </p>
            ))}
            <Link
              href="/knowledge"
              className="mt-1 inline-flex h-9 items-center justify-center rounded-sm border border-[#d4b5b5] bg-white px-3 text-sm text-[#7a3030] hover:bg-[#f7f9fb]"
            >
              重新加载
            </Link>
          </div>
        ) : null}

        <KnowledgeStats stats={stats} />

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
              <>
                {documents.length === 0 && !errors.documents ? (
                  <EmptyState message="数据库中暂无规范文件" />
                ) : null}
                {documents.length > 0 ? (
                  <RegulationTable
                    items={filteredRegulations}
                    onViewDetail={(id) => setDetail({ kind: "regulation", id })}
                  />
                ) : null}
                {errors.documents && documents.length === 0 ? (
                  <EmptyState message={errors.documents} />
                ) : null}
              </>
            ) : null}

            {activeTab === "cases" ? (
              <>
                {cases.length === 0 && !errors.cases ? (
                  <EmptyState message="数据库中暂无案例记录" />
                ) : null}
                {cases.length > 0 ? (
                  <>
                    <CaseTable
                      items={filteredCases}
                      onViewDetail={(id) => setDetail({ kind: "case", id })}
                    />
                    {hasDemoUnverifiedCases ? (
                      <p
                        role="note"
                        className="mt-4 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
                      >
                        以上案例中包含演示数据，尚未进行真实来源核验，不得作为正式法律依据。
                      </p>
                    ) : null}
                  </>
                ) : null}
                {errors.cases && cases.length === 0 ? (
                  <EmptyState message={errors.cases} />
                ) : null}
              </>
            ) : null}

            {activeTab === "rules" ? (
              <>
                {rules.length === 0 && !errors.rules ? (
                  <EmptyState message="数据库中暂无审查规则" />
                ) : null}
                {rules.length > 0 ? (
                  <RuleTable
                    items={filteredRules}
                    onViewDetail={(id) => setDetail({ kind: "rule", id })}
                  />
                ) : null}
                {errors.rules && rules.length === 0 ? (
                  <EmptyState message={errors.rules} />
                ) : null}
              </>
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

function EmptyState({ message }: { message: string }) {
  return (
    <p className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-sm text-muted">
      {message}
    </p>
  );
}

function unique(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values));
}
