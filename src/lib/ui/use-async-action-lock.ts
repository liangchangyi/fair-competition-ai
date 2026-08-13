"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 独立异步操作的提交锁：同步 ref 防双击 + pending UI 状态。
 * 不跨操作共享；不自动重试写请求。
 */
export function useAsyncActionLock() {
  const lockRef = useRef(false);
  const mountedRef = useRef(true);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    if (lockRef.current) {
      return undefined;
    }

    lockRef.current = true;
    if (mountedRef.current) {
      setPending(true);
    }

    try {
      return await action();
    } finally {
      lockRef.current = false;
      if (mountedRef.current) {
        setPending(false);
      }
    }
  }, []);

  const isLocked = useCallback(() => lockRef.current, []);

  return { pending, run, isLocked } as const;
}
