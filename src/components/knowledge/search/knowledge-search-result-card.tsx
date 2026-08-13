"use client";

import { useState } from "react";
import {
  formatKnowledgeCitation,
  formatSimilarityPercent,
  getValidityStatusLabel,
  isSafeExternalUrl,
} from "@/lib/knowledge/search-utils";
import {
  formatArticleNumber,
  formatParagraphNumber,
} from "@/lib/legal/format-legal-reference";
import type { KnowledgeSearchResult } from "@/types/knowledge-search";

type KnowledgeSearchResultCardProps = {
  rank: number;
  result: KnowledgeSearchResult;
};

function formatPageRange(
  start: number | null,
  end: number | null,
): string | null {
  if (start === null && end === null) {
    return null;
  }
  if (start !== null && end !== null && start !== end) {
    return `第${start}—${end}页`;
  }
  const page = start ?? end;
  return page !== null ? `第${page}页` : null;
}

export function KnowledgeSearchResultCard({
  rank,
  result,
}: KnowledgeSearchResultCardProps) {
  const [copied, setCopied] = useState(false);
  const validityLabel = getValidityStatusLabel(result.validityStatus);
  const pageInfo = formatPageRange(result.sourcePageStart, result.sourcePageEnd);
  const hasSafeSource = isSafeExternalUrl(result.sourceUrl);

  async function handleCopyCitation() {
    const citation = formatKnowledgeCitation({
      documentTitle: result.documentTitle,
      articleNumber: result.articleNumber,
      sectionTitle: result.sectionTitle,
      issuingAuthority: result.issuingAuthority,
      validityStatusLabel: validityLabel,
      sourceUrl: result.sourceUrl,
    });

    try {
      await navigator.clipboard.writeText(citation);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <article className="rounded-sm border border-border bg-surface px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">排名 {rank}</p>
          <h3 className="mt-1 font-serif text-lg font-semibold text-accent">
            {result.documentTitle}
          </h3>
        </div>
        <p className="rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground">
          语义相似度：{formatSimilarityPercent(result.similarity)}
        </p>
      </div>

      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">发文机关</dt>
          <dd className="mt-1 text-foreground">
            {result.issuingAuthority ?? "待核实"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">文档类型</dt>
          <dd className="mt-1 text-foreground">
            {result.documentType ?? "待核实"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">效力状态</dt>
          <dd className="mt-1 text-foreground">{validityLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">章节路径</dt>
          <dd className="mt-1 text-foreground">
            {result.sectionPath ?? result.sectionTitle ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">条文编号</dt>
          <dd className="mt-1 text-foreground">
            {formatArticleNumber(result.articleNumber) ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">段落编号</dt>
          <dd className="mt-1 text-foreground">
            {formatParagraphNumber(result.paragraphNumber) ?? "—"}
          </dd>
        </div>
      </dl>

      <p className="mt-2 text-xs leading-6 text-[#7a5b20]">
        相似度仅反映语义接近程度，不代表该条文必然适用于具体案件。
      </p>

      <div className="mt-4 rounded-sm border border-border bg-background px-3 py-3">
        <p className="text-xs text-muted">正文内容</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-foreground">
          {result.content}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
        {pageInfo ? <span>{pageInfo}</span> : null}
        {hasSafeSource && result.sourceUrl ? (
          <a
            href={result.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent hover:underline"
          >
            查看原始来源
          </a>
        ) : (
          <span>暂无可验证的原始来源链接</span>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          void handleCopyCitation();
        }}
        className="mt-4 inline-flex h-9 items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-accent hover:bg-white"
      >
        {copied ? "已复制引用" : "复制引用"}
      </button>
    </article>
  );
}
