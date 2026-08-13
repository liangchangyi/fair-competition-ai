"use client";

import Link from "next/link";

type PageErrorPanelProps = {
  title: string;
  message: string;
  onReset?: () => void;
  homeHref?: string;
  homeLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
};

export function PageErrorPanel({
  title,
  message,
  onReset,
  homeHref = "/",
  homeLabel = "返回首页",
  secondaryHref,
  secondaryLabel,
}: PageErrorPanelProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6">
        <div
          role="alert"
          className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-5"
        >
          <h1 className="font-serif text-xl font-semibold tracking-wide text-accent">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#7a3030]">{message}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {onReset ? (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                重新加载
              </button>
            ) : null}
            <Link
              href={homeHref}
              className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {homeLabel}
            </Link>
            {secondaryHref && secondaryLabel ? (
              <Link
                href={secondaryHref}
                className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {secondaryLabel}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
