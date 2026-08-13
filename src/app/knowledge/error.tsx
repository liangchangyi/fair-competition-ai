"use client";

import { useEffect } from "react";
import { PageErrorPanel } from "@/components/errors/page-error-panel";
import { logPageErrorBoundary } from "@/lib/errors/page-error-boundary-log";

type KnowledgeErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function KnowledgeError({ error, reset }: KnowledgeErrorProps) {
  useEffect(() => {
    logPageErrorBoundary({
      routeGroup: "knowledge",
      hasDigest: typeof error.digest === "string" && error.digest.length > 0,
    });
  }, [error]);

  return (
    <PageErrorPanel
      title="知识库页面暂时无法加载"
      message="知识库页面暂时无法加载，请稍后重试。"
      onReset={reset}
    />
  );
}
