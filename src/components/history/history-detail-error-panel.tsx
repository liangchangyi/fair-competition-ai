"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type HistoryDetailErrorPanelProps = {
  message: string;
  retryable: boolean;
};

export function HistoryDetailErrorPanel({
  message,
  retryable,
}: HistoryDetailErrorPanelProps) {
  const router = useRouter();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6">
        <div
          role="alert"
          className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-5"
        >
          <p className="text-sm leading-7 text-[#7a3030]">{message}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {retryable ? (
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                重新加载
              </button>
            ) : null}
            <Link
              href="/history"
              className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-[#e8eef5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              返回审查记录
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
