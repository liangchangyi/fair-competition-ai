"use client";

import { useEffect } from "react";
import { PageErrorPanel } from "@/components/errors/page-error-panel";
import { logPageErrorBoundary } from "@/lib/errors/page-error-boundary-log";
import "./globals.css";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    logPageErrorBoundary({
      routeGroup: "global",
      hasDigest: typeof error.digest === "string" && error.digest.length > 0,
    });
  }, [error]);

  return (
    <html lang="zh-CN">
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <PageErrorPanel
          title="系统暂时无法显示该页面"
          message="系统暂时无法显示该页面。请重新加载；如果问题持续存在，请稍后再试。"
          onReset={reset}
        />
      </body>
    </html>
  );
}
