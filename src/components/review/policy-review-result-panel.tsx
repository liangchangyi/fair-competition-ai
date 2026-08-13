"use client";

import { HumanReviewPanel } from "@/components/review/human-review-panel";
import { OverallRiskAssessmentSection } from "@/components/review/overall-risk-assessment-section";
import { ReviewGenerationMetaSection } from "@/components/review/review-generation-meta-section";
import type {
  PolicyReviewPayload,
  PolicyReviewRiskItem,
} from "@/types/policy-review";
import {
  POLICY_REVIEW_DISCLAIMER,
  POLICY_REVIEW_ITEM_RISK_LABELS,
  POLICY_REVIEW_RISK_TYPE_LABELS,
} from "@/types/policy-review";
import {
  createDefaultHumanReview,
  type HumanReviewInfo,
} from "@/types/human-review";

type Props = {
  answer: PolicyReviewPayload;
  onCitationClick: (sourceId: string) => void;
  taskId?: string | null;
  humanReview?: HumanReviewInfo;
  onHumanReviewSaved?: (info: HumanReviewInfo) => void;
  /** 为 false 时由外层单独展示人工复核区，避免重复 */
  includeHumanReview?: boolean;
};

function ListSection({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm font-semibold tracking-wide text-foreground">
        {title}
      </h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-7">
        {items.map((item) => (
          <li key={`${title}-${item}`}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function RiskItemCard({
  item,
  onCitationClick,
}: {
  item: PolicyReviewRiskItem;
  onCitationClick: (sourceId: string) => void;
}) {
  return (
    <article className="rounded-sm border border-border bg-background px-4 py-3">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-sm border border-border px-2 py-0.5">
          {POLICY_REVIEW_ITEM_RISK_LABELS[item.riskLevel]}
        </span>
        <span className="rounded-sm border border-border px-2 py-0.5">
          {POLICY_REVIEW_RISK_TYPE_LABELS[item.riskType]}
        </span>
      </div>
      <h4 className="mt-2 text-sm font-semibold">{item.title}</h4>
      <p className="mt-2 text-xs text-muted">政策原文摘录</p>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-7">
        {item.policyExcerpt}
      </p>
      <p className="mt-3 text-xs text-muted">风险问题</p>
      <p className="mt-1 text-sm leading-7">{item.issue}</p>
      <p className="mt-3 text-xs text-muted">初步分析</p>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-7">{item.analysis}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {item.citationIds.map((id) => (
          <button
            key={`${item.id}-${id}`}
            type="button"
            onClick={() => onCitationClick(id)}
            className="rounded-sm border border-accent/30 bg-[#e8eef5] px-2 py-0.5 text-xs text-accent"
          >
            [{id}]
          </button>
        ))}
      </div>
      {item.missingFacts.length > 0 ? (
        <div className="mt-3">
          <p className="text-xs text-muted">缺失事实</p>
          <ul className="mt-1 list-disc pl-5 text-sm leading-7">
            {item.missingFacts.map((fact) => (
              <li key={`${item.id}-${fact}`}>{fact}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-3 text-xs text-muted">修改建议</p>
      <p className="mt-1 text-sm leading-7">{item.recommendation}</p>
    </article>
  );
}

export function PolicyReviewResultPanel({
  answer,
  onCitationClick,
  taskId = null,
  humanReview,
  onHumanReviewSaved,
  includeHumanReview = true,
}: Props) {
  return (
    <div className="space-y-5">
      <p
        role="note"
        className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
      >
        {POLICY_REVIEW_DISCLAIMER}
      </p>

      {includeHumanReview ? (
        <HumanReviewPanel
          key={taskId ?? "pending-review"}
          taskId={taskId}
          initial={humanReview ?? createDefaultHumanReview()}
          onSaved={onHumanReviewSaved}
        />
      ) : null}

      <section>
        <h3 className="text-sm font-semibold">审查摘要</h3>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
          {answer.summary}
        </p>
      </section>

      <OverallRiskAssessmentSection answer={answer} />

      <ReviewGenerationMetaSection answer={answer} />

      <section>
        <h3 className="text-sm font-semibold">审查范围</h3>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
          {answer.reviewScope}
        </p>
      </section>

      <ListSection title="已知事实" items={answer.knownFacts} />

      {answer.applicableStandards.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold">适用依据</h3>
          <ul className="mt-3 space-y-3">
            {answer.applicableStandards.map((standard) => (
              <li
                key={standard.title}
                className="rounded-sm border border-border bg-background px-4 py-3"
              >
                <p className="text-sm font-medium">{standard.title}</p>
                <p className="mt-1 text-sm leading-7">{standard.description}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {standard.citationIds.map((id) => (
                    <button
                      key={`${standard.title}-${id}`}
                      type="button"
                      onClick={() => onCitationClick(id)}
                      className="rounded-sm border border-accent/30 bg-[#e8eef5] px-2 py-0.5 text-xs text-accent"
                    >
                      [{id}]
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {answer.riskItems.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold">风险事项</h3>
          <div className="mt-3 space-y-3">
            {answer.riskItems.map((item) => (
              <RiskItemCard
                key={item.id}
                item={item}
                onCitationClick={onCitationClick}
              />
            ))}
          </div>
        </section>
      ) : null}

      <ListSection title="事实缺口" items={answer.factualGaps} />
      <ListSection title="例外规定核实事项" items={answer.exceptionsToVerify} />
      <ListSection title="修改建议" items={answer.recommendations} />

      {answer.citedSourceIds.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold">引用来源</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {answer.citedSourceIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onCitationClick(id)}
                className="rounded-sm border border-accent/30 bg-[#e8eef5] px-2 py-0.5 text-xs text-accent"
              >
                [{id}]
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <p
        role="note"
        className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
      >
        {answer.disclaimer || POLICY_REVIEW_DISCLAIMER}
      </p>
    </div>
  );
}
