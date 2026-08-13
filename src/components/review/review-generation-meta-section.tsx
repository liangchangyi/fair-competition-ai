"use client";

import { useId, useState } from "react";
import {
  buildReviewGenerationMetaView,
  LEGACY_GENERATION_META_NOTICE,
} from "@/lib/review/format-review-generation-meta-view";
import type { PolicyReviewPayload } from "@/types/policy-review";

type Props = {
  answer: PolicyReviewPayload;
};

/**
 * 生成版本与审计追踪元数据展示（新结果、历史详情、轮询完成页共用）。
 */
export function ReviewGenerationMetaSection({ answer }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const view = buildReviewGenerationMetaView(answer.reviewGenerationMeta);

  if (!view) {
    return (
      <section className="min-w-0">
        <h3 className="text-sm font-semibold">生成与规则版本</h3>
        <p className="mt-2 break-words text-xs leading-6 text-muted">
          {LEGACY_GENERATION_META_NOTICE}
        </p>
      </section>
    );
  }

  return (
    <section className="min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="rounded-sm text-sm font-semibold text-foreground underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {open ? "收起生成与规则版本" : "生成与规则版本"}
      </button>

      {open ? (
        <div
          id={panelId}
          className="mt-3 min-w-0 space-y-2 break-words rounded-sm border border-border bg-[#f7f9fb] px-4 py-3 text-sm leading-7"
        >
          <p>
            <span className="text-muted">结果结构版本：</span>
            {view.resultSchemaVersion}
          </p>
          <p>
            <span className="text-muted">提示词版本：</span>
            {view.promptVersion}
          </p>
          <p>
            <span className="text-muted">检索配置版本：</span>
            {view.retrievalVersion}
          </p>
          <p>
            <span className="text-muted">风险规则版本：</span>
            {view.riskRuleVersion}
          </p>
          <p>
            <span className="text-muted">审查模型：</span>
            {view.modelLine}
          </p>
          <p>
            <span className="text-muted">向量模型：</span>
            {view.embeddingLine}
          </p>
          <p>
            <span className="text-muted">检索来源：</span>
            {view.retrievalLine}
          </p>
          <p>
            <span className="text-muted">生成时间：</span>
            {view.generatedAtLabel}
          </p>
        </div>
      ) : null}
    </section>
  );
}
