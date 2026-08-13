"use client";

import type { KeyboardEvent } from "react";
import {
  DEFAULT_MATCH_COUNT,
  DEFAULT_MIN_SIMILARITY,
  KNOWLEDGE_SEARCH_MATCH_COUNT_OPTIONS,
  KNOWLEDGE_SEARCH_SIMILARITY_OPTIONS,
} from "@/types/knowledge-search";

type KnowledgeSearchFormProps = {
  query: string;
  matchCount: number;
  minSimilarity: number;
  searching: boolean;
  onQueryChange: (value: string) => void;
  onMatchCountChange: (value: number) => void;
  onMinSimilarityChange: (value: number) => void;
  onSubmit: () => void;
};

export function KnowledgeSearchForm({
  query,
  matchCount,
  minSimilarity,
  searching,
  onQueryChange,
  onMatchCountChange,
  onMinSimilarityChange,
  onSubmit,
}: KnowledgeSearchFormProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSubmit();
    }
  }

  return (
    <div className="space-y-4 rounded-sm border border-border bg-surface px-4 py-4">
      <label className="block">
        <span className="text-xs text-muted">检索问题</span>
        <textarea
          value={query}
          disabled={searching}
          rows={4}
          placeholder="例如：行政机关给予特定经营者财政奖励，是否可能影响公平竞争？"
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={handleKeyDown}
          className="mt-2 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm leading-7 text-foreground placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-xs text-muted">检索数量</span>
          <select
            value={matchCount}
            disabled={searching}
            onChange={(event) => onMatchCountChange(Number(event.target.value))}
            className="mt-2 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            {KNOWLEDGE_SEARCH_MATCH_COUNT_OPTIONS.map((count) => (
              <option key={count} value={count}>
                {count}
                {count === DEFAULT_MATCH_COUNT ? "（默认）" : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          <span className="text-xs text-muted">最低相似度</span>
          <select
            value={minSimilarity}
            disabled={searching}
            onChange={(event) =>
              onMinSimilarityChange(Number(event.target.value))
            }
            className="mt-2 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            {KNOWLEDGE_SEARCH_SIMILARITY_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value.toFixed(2)}
                {value === DEFAULT_MIN_SIMILARITY ? "（默认）" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="text-xs leading-6 text-muted">
        阈值越高，结果通常越严格，但可能遗漏相关材料。
      </p>

      <button
        type="button"
        disabled={searching}
        onClick={onSubmit}
        className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {searching ? "正在生成查询向量并检索知识库……" : "开始语义检索"}
      </button>
    </div>
  );
}
