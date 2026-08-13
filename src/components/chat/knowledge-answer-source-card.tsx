"use client";

import {
  formatSimilarityPercent,
  getValidityStatusLabel,
  isSafeExternalUrl,
} from "@/lib/knowledge/search-utils";
import {
  formatArticleNumber,
  formatParagraphNumber,
} from "@/lib/legal/format-legal-reference";
import type { KnowledgeAnswerSource } from "@/types/knowledge-answer";

type KnowledgeAnswerSourceCardProps = {
  source: KnowledgeAnswerSource;
  highlighted?: boolean;
};

export function KnowledgeAnswerSourceCard({
  source,
  highlighted = false,
}: KnowledgeAnswerSourceCardProps) {
  const validityLabel = getValidityStatusLabel(source.validityStatus);
  const hasSafeSource = isSafeExternalUrl(source.sourceUrl);

  return (
    <article
      id={`source-${source.sourceId}`}
      className={[
        "scroll-mt-24 rounded-sm border bg-surface px-4 py-4 transition-colors",
        highlighted
          ? "border-accent bg-[#eef4fa]"
          : "border-border",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">
            来源编号 {source.sourceId} · 排名 {source.rank}
          </p>
          {source.retrievalHitLabels.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {source.retrievalHitLabels.map((label) => (
                <span
                  key={`${source.sourceId}-${label}`}
                  className="rounded-sm border border-border bg-background px-2 py-0.5 text-xs text-accent"
                >
                  {label}
                </span>
              ))}
            </div>
          ) : null}
          <h3 className="mt-1 font-serif text-lg font-semibold text-accent">
            {source.documentTitle}
          </h3>
        </div>
        <p className="rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground">
          语义相似度：{formatSimilarityPercent(source.similarity)}
        </p>
      </div>

      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">发文机关</dt>
          <dd className="mt-1 text-foreground">
            {source.issuingAuthority ?? "待核实"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">文档类型</dt>
          <dd className="mt-1 text-foreground">
            {source.documentType ?? "待核实"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">效力状态</dt>
          <dd className="mt-1 text-foreground">{validityLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">章节路径</dt>
          <dd className="mt-1 text-foreground">{source.sectionPath ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">条文编号</dt>
          <dd className="mt-1 text-foreground">
            {formatArticleNumber(source.articleNumber) ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">段落编号</dt>
          <dd className="mt-1 text-foreground">
            {formatParagraphNumber(source.paragraphNumber) ?? "—"}
          </dd>
        </div>
      </dl>

      <p className="mt-2 text-xs leading-6 text-[#7a5b20]">
        语义相似度只表示文本接近程度，不代表该条文必然适用。检索路径标签不代表法律效力。
      </p>

      <div className="mt-4 rounded-sm border border-border bg-background px-3 py-3">
        <p className="text-xs text-muted">正文</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-foreground">
          {source.content}
        </p>
        {source.truncated ? (
          <p className="mt-2 text-xs text-muted">该来源正文已因长度限制节选。</p>
        ) : null}
      </div>

      <div className="mt-3 text-xs text-muted">
        {hasSafeSource && source.sourceUrl ? (
          <a
            href={source.sourceUrl}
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
    </article>
  );
}
