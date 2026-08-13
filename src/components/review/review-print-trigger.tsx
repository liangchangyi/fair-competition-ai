"use client";

import { useEffect } from "react";

type Props = {
  enabled: boolean;
};

/** 打开打印版页面后触发系统打印（用户可另存为 PDF） */
export function ReviewPrintTrigger({ enabled }: Props) {
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => {
      window.print();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [enabled]);

  return null;
}
