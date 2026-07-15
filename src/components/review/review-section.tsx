import type { ReactNode } from "react";

type ReviewSectionProps = {
  title: string;
  children: ReactNode;
};

export function ReviewSection({ title, children }: ReviewSectionProps) {
  return (
    <section className="rounded-sm border border-border bg-surface px-4 py-4">
      <h2 className="border-b border-border pb-3 text-sm font-semibold tracking-wide text-foreground">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
