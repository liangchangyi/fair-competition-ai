import type { Citation } from "@/types/citation";

type CitationCardProps = {
  citation: Citation;
};

export function CitationCard({ citation }: CitationCardProps) {
  return (
    <article className="rounded-sm border border-border bg-surface px-4 py-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-sm bg-accent px-2 py-0.5 text-xs font-medium text-white">
          {citation.kind}
        </span>
        {citation.kind === "现行规范" ? (
          <span className="rounded-sm border border-border px-2 py-0.5 text-xs text-muted">
            {citation.status}
          </span>
        ) : (
          <span className="rounded-sm border border-border px-2 py-0.5 text-xs text-muted">
            编号 {citation.ruleId}
          </span>
        )}
      </div>

      <h3 className="text-sm font-semibold tracking-wide text-foreground">
        {citation.name}
      </h3>

      {citation.kind === "现行规范" ? (
        <p className="mt-2 text-xs leading-6 text-muted">
          条文：{citation.article}
        </p>
      ) : null}

      <p className="mt-2 text-sm leading-7 text-muted">{citation.summary}</p>
    </article>
  );
}
