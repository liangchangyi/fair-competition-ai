"use client";

import { useEffect } from "react";
import { PageErrorPanel } from "@/components/errors/page-error-panel";
import { logPageErrorBoundary } from "@/lib/errors/page-error-boundary-log";

type RootErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function RootError({ error, reset }: RootErrorProps) {
  useEffect(() => {
    logPageErrorBoundary({
      routeGroup: "root",
      hasDigest: typeof error.digest === "string" && error.digest.length > 0,
    });
  }, [error]);

  return (
    <PageErrorPanel
      title="页面暂时无法加载"
      message="页面暂时无法加载，请稍后重试。"
      onReset={reset}
    />
  );
}
