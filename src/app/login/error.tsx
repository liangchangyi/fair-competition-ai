"use client";

import { useEffect } from "react";
import { PageErrorPanel } from "@/components/errors/page-error-panel";
import { logPageErrorBoundary } from "@/lib/errors/page-error-boundary-log";

type LoginErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function LoginError({ error, reset }: LoginErrorProps) {
  useEffect(() => {
    logPageErrorBoundary({
      routeGroup: "login",
      hasDigest: typeof error.digest === "string" && error.digest.length > 0,
    });
  }, [error]);

  return (
    <PageErrorPanel
      title="登录暂时无法完成"
      message="登录请求未返回有效结果。常见原因是认证服务响应超时或网络不稳定，请稍后重试。"
      onReset={reset}
    />
  );
}
