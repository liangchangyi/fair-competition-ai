"use client";

import { useState } from "react";
import {
  formatArticleNumber,
  formatParagraphNumber,
} from "@/lib/legal/format-legal-reference";
import type { DocumentChunkDraft } from "@/types/document-chunk";

type ChunkPreviewCardProps = {
  chunk: DocumentChunkDraft;
};

export function ChunkPreviewCard({ chunk }: ChunkPreviewCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");

  const preview =
    chunk.content.length > 280 && !expanded
      ? `${chunk.content.slice(0, 280)}…`
      : chunk.content;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(chunk.content);
      setCopyMessage("已复制正文");
    } catch {
      setCopyMessage("复制失败，请手动选择文本");
    }
  }

  return (
    <article className="rounded-sm border border-border bg-surface px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-accent">
            切片序号：{chunk.chunkIndex}
          </p>
          <dl className="mt-2 space-y-1 text-xs leading-6 text-muted">
            <div>章节标题：{chunk.sectionTitle ?? "（无）"}</div>
            <div>章节路径：{chunk.sectionPath ?? "（无）"}</div>
            <div>
              条文编号：
              {formatArticleNumber(chunk.articleNumber) ?? "（无）"}
            </div>
            <div>
              段落/子切片：
              {formatParagraphNumber(chunk.paragraphNumber) ?? "（无）"}
            </div>
            <div>正文字符数：{chunk.content.length}</div>
            <div>contentHash：{chunk.contentHash.slice(0, 12)}…</div>
          </dl>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {expanded || chunk.content.length <= 280 ? "收起全文" : "展开全文"}
          </button>
          <button
            type="button"
            onClick={() => {
              void handleCopy();
            }}
            className="rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            复制正文
          </button>
        </div>
      </div>

      {chunk.warningMessages.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {chunk.warningMessages.map((warning) => (
            <span
              key={warning}
              className="rounded-sm border border-[#d6c7a1] bg-[#f7f1e4] px-2 py-0.5 text-xs text-[#7a5b20]"
            >
              {warning}
            </span>
          ))}
        </div>
      ) : null}

      <pre className="mt-3 whitespace-pre-wrap break-words rounded-sm border border-border bg-background px-3 py-3 text-sm leading-7 text-foreground">
        {preview}
      </pre>
      {copyMessage ? (
        <p role="status" className="mt-2 text-xs text-accent">
          {copyMessage}
        </p>
      ) : null}
    </article>
  );
}
