"use client";

import { useEffect } from "react";
import { PageErrorPanel } from "@/components/errors/page-error-panel";
import { logPageErrorBoundary } from "@/lib/errors/page-error-boundary-log";

type ReviewErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ReviewError({ error, reset }: ReviewErrorProps) {
  useEffect(() => {
    logPageErrorBoundary({
      routeGroup: "review",
      hasDigest: typeof error.digest === "string" && error.digest.length > 0,
    });
  }, [error]);

  return (
    <PageErrorPanel
      title="审查工作区暂时无法加载"
      message="审查工作区暂时无法加载，请稍后重试。"
      onReset={reset}
    />
  );
}
