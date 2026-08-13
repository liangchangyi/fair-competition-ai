"use client";

import type {
  KnowledgeAnswerPayload,
  KnowledgeAnswerSection,
} from "@/types/knowledge-answer";
import { ANSWER_STATUS_LABELS } from "@/types/knowledge-answer";

type KnowledgeAnswerPanelProps = {
  question: string;
  answer: KnowledgeAnswerPayload;
  onCitationClick: (sourceId: string) => void;
};

function AnswerSectionList({
  title,
  items,
}: {
  title: string;
  items: string[];
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section>
      <h3 className="text-sm font-semibold tracking-wide text-foreground">
        {title}
      </h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-7 text-foreground">
        {items.map((item) => (
          <li key={`${title}-${item}`}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function AnalysisSection({
  section,
  onCitationClick,
}: {
  section: KnowledgeAnswerSection;
  onCitationClick: (sourceId: string) => void;
}) {
  return (
    <article className="rounded-sm border border-border bg-background px-4 py-3">
      <h4 className="text-sm font-semibold text-foreground">{section.heading}</h4>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-foreground">
        {section.content}
      </p>
      {section.citationIds.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {section.citationIds.map((sourceId) => (
            <button
              key={`${section.heading}-${sourceId}`}
              type="button"
              onClick={() => onCitationClick(sourceId)}
              className="rounded-sm border border-accent/30 bg-[#e8eef5] px-2 py-0.5 text-xs font-medium text-accent hover:bg-white"
            >
              [{sourceId}]
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function KnowledgeAnswerPanel({
  question,
  answer,
  onCitationClick,
}: KnowledgeAnswerPanelProps) {
  return (
    <div className="space-y-5">
      <article className="rounded-sm border border-accent/20 bg-[#e8eef5] px-4 py-3.5">
        <p className="mb-2 text-xs font-medium tracking-wide text-muted">
          用户提问
        </p>
        <p className="whitespace-pre-wrap text-sm leading-7 text-foreground">
          {question}
        </p>
      </article>

      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-sm border border-border bg-background px-2.5 py-1 text-xs font-medium text-accent">
          {ANSWER_STATUS_LABELS[answer.status]}
        </span>
      </div>

      <section>
        <h3 className="text-sm font-semibold tracking-wide text-foreground">
          初步结论
        </h3>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-foreground">
          {answer.summary}
        </p>
      </section>

      <AnswerSectionList title="已知事实" items={answer.knownFacts} />
      <AnswerSectionList title="待分析问题" items={answer.legalIssues} />

      {answer.analysis.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold tracking-wide text-foreground">
            分析
          </h3>
          <div className="mt-3 space-y-3">
            {answer.analysis.map((section) => (
              <AnalysisSection
                key={section.heading}
                section={section}
                onCitationClick={onCitationClick}
              />
            ))}
          </div>
        </section>
      ) : null}

      <AnswerSectionList title="事实缺口" items={answer.factualGaps} />
      <AnswerSectionList title="风险提示" items={answer.riskNotes} />
      <AnswerSectionList title="下一步建议" items={answer.nextSteps} />

      {answer.citedSourceIds.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold tracking-wide text-foreground">
            引用依据
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {answer.citedSourceIds.map((sourceId) => (
              <button
                key={sourceId}
                type="button"
                onClick={() => onCitationClick(sourceId)}
                className="rounded-sm border border-accent/30 bg-[#e8eef5] px-2 py-0.5 text-xs font-medium text-accent hover:bg-white"
              >
                [{sourceId}]
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
