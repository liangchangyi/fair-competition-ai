import type { ReactNode } from "react";

type SettingsSectionProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

export function SettingsSection({
  title,
  description,
  children,
}: SettingsSectionProps) {
  return (
    <section className="rounded-sm border border-border bg-surface px-4 py-5 sm:px-5">
      <header className="border-b border-border pb-3">
        <h2 className="text-base font-semibold tracking-wide text-foreground">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        ) : null}
      </header>
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  );
}
