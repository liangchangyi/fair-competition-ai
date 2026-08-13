"use client";

import { useEffect } from "react";
import { PageErrorPanel } from "@/components/errors/page-error-panel";
import { logPageErrorBoundary } from "@/lib/errors/page-error-boundary-log";

type HistoryErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function HistoryError({ error, reset }: HistoryErrorProps) {
  useEffect(() => {
    logPageErrorBoundary({
      routeGroup: "history",
      hasDigest: typeof error.digest === "string" && error.digest.length > 0,
    });
  }, [error]);

  return (
    <PageErrorPanel
      title="历史记录页面暂时无法加载"
      message="历史记录页面暂时无法加载，请稍后重试。"
      onReset={reset}
      secondaryHref="/history"
      secondaryLabel="返回历史记录"
    />
  );
}
