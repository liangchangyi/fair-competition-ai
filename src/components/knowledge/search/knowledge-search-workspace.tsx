"use client";

import Link from "next/link";
import { useState } from "react";
import { KnowledgeSearchEmptyState } from "./knowledge-search-empty-state";
import { KnowledgeSearchFiltersPanel } from "./knowledge-search-filters";
import { KnowledgeSearchForm } from "./knowledge-search-form";
import { KnowledgeSearchResults } from "./knowledge-search-results";
import type {
  KnowledgeSearchFilterOptions,
  KnowledgeSearchResponse,
  KnowledgeSearchResult,
} from "@/types/knowledge-search";
import {
  DEFAULT_MATCH_COUNT,
  DEFAULT_MIN_SIMILARITY,
} from "@/types/knowledge-search";

type KnowledgeSearchWorkspaceProps = {
  filterOptions: KnowledgeSearchFilterOptions;
};

export function KnowledgeSearchWorkspace({
  filterOptions,
}: KnowledgeSearchWorkspaceProps) {
  const [query, setQuery] = useState("");
  const [matchCount, setMatchCount] = useState(DEFAULT_MATCH_COUNT);
  const [minSimilarity, setMinSimilarity] = useState(DEFAULT_MIN_SIMILARITY);
  const [documentId, setDocumentId] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [validityStatus, setValidityStatus] = useState("");
  const [includeRepealed, setIncludeRepealed] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<KnowledgeSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );

  async function handleSearch() {
    if (searching) {
      return;
    }

    setSearching(true);
    setError(null);

    try {
      const response = await fetch("/api/knowledge/search", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          matchCount,
          minSimilarity,
          filters: {
            documentId: documentId || undefined,
            documentType: documentType || undefined,
            validityStatus: validityStatus || undefined,
            includeRepealed,
          },
        }),
        cache: "no-store",
      });

      const payload = (await response.json()) as KnowledgeSearchResponse;
      setHasSearched(true);

      if (!payload.ok) {
        setResults([]);
        setError({ code: payload.code, message: payload.message });
        return;
      }

      setResults(payload.results);
    } catch {
      setHasSearched(true);
      setResults([]);
      setError({
        code: "SEARCH_UNKNOWN_ERROR",
        message: "语义检索请求失败，请稍后重试",
      });
    } finally {
      setSearching(false);
    }
  }

  const showNoVectors =
    filterOptions.completedChunkCount === 0 && !hasSearched;
  const showNoResults =
    hasSearched && !error && results.length === 0 && !showNoVectors;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border px-4 py-5 sm:px-6">
        <p className="text-xs text-muted">
          <Link href="/knowledge" className="text-accent hover:underline">
            知识库管理
          </Link>
          <span className="mx-2">/</span>
          <span>语义检索</span>
        </p>
        <h1 className="mt-2 font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
          法律知识语义检索
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
          根据问题含义检索知识库中的相关规范条文。本页面只返回相关材料，不自动形成法律结论。
        </p>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6">
        <KnowledgeSearchForm
          query={query}
          matchCount={matchCount}
          minSimilarity={minSimilarity}
          searching={searching}
          onQueryChange={setQuery}
          onMatchCountChange={setMatchCount}
          onMinSimilarityChange={setMinSimilarity}
          onSubmit={() => {
            void handleSearch();
          }}
        />

        <KnowledgeSearchFiltersPanel
          documentId={documentId}
          documentType={documentType}
          validityStatus={validityStatus}
          includeRepealed={includeRepealed}
          disabled={searching}
          options={filterOptions}
          onDocumentIdChange={setDocumentId}
          onDocumentTypeChange={setDocumentType}
          onValidityStatusChange={setValidityStatus}
          onIncludeRepealedChange={setIncludeRepealed}
        />

        {error ? (
          <div
            role="alert"
            className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-3 text-sm text-[#7a3030]"
          >
            <p>安全错误代码：{error.code}</p>
            <p className="mt-1">{error.message}</p>
          </div>
        ) : null}

        {showNoVectors ? (
          <KnowledgeSearchEmptyState variant="no-vectors" />
        ) : showNoResults ? (
          <KnowledgeSearchEmptyState variant="no-results" />
        ) : results.length > 0 ? (
          <KnowledgeSearchResults results={results} />
        ) : (
          <KnowledgeSearchEmptyState variant="idle" />
        )}
      </div>
    </div>
  );
}
