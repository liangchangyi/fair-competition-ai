"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { EmbeddingGenerationActions } from "./embedding-generation-actions";
import { EmbeddingProgress } from "./embedding-progress";
import { EmbeddingStatusSummary } from "./embedding-status-summary";
import type {
  EmbeddingGenerationApiResponse,
  EmbeddingGenerationStats,
} from "@/types/embedding-generation";

type EmbeddingGenerationWorkspaceProps = {
  initialStats: EmbeddingGenerationStats | null;
  statsError: string | null;
};

export function EmbeddingGenerationWorkspace({
  initialStats,
  statsError,
}: EmbeddingGenerationWorkspaceProps) {
  const [stats, setStats] = useState<EmbeddingGenerationStats | null>(
    initialStats,
  );
  const [running, setRunning] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [batchesProcessed, setBatchesProcessed] = useState(0);
  const [completedChunks, setCompletedChunks] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const stopRef = useRef(false);
  const runningRef = useRef(false);

  const remainingChunks = stats ? stats.pending + stats.failed : 0;

  const refreshStatsFromResponse = useCallback(
    (response: EmbeddingGenerationApiResponse) => {
      setStats((current) => {
        if (!current) {
          return {
            total:
              response.remainingPending +
              response.remainingFailed +
              (response.ok ? response.completedCount : 0),
            pending: response.remainingPending,
            failed: response.remainingFailed,
            processing: 0,
            completed: response.ok ? response.completedCount : 0,
          };
        }
        return {
          total: current.total,
          pending: response.remainingPending,
          failed: response.remainingFailed,
          processing: 0,
          completed:
            current.total - response.remainingPending - response.remainingFailed,
        };
      });
    },
    [],
  );

  const runBatches = useCallback(
    async (retryFailed: boolean) => {
      if (runningRef.current) {
        return;
      }

      runningRef.current = true;
      stopRef.current = false;
      setStopRequested(false);
      setRunning(true);
      setStatusMessage(retryFailed ? "正在重试失败切片" : "正在生成向量…");

      try {
        let localBatches = 0;
        let localCompleted = 0;
        let shouldContinue = true;

        while (shouldContinue && !stopRef.current) {
          const response = await fetch("/api/knowledge/embeddings/generate", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ retryFailed }),
            cache: "no-store",
          });

          const payload =
            (await response.json()) as EmbeddingGenerationApiResponse;

          refreshStatsFromResponse(payload);

          if (payload.claimedCount > 0) {
            localBatches += 1;
            localCompleted += payload.ok ? payload.completedCount : 0;
            setBatchesProcessed(localBatches);
            setCompletedChunks(localCompleted);
          }

          if (!payload.ok) {
            setStatusMessage(`${payload.message}（${payload.code}）`);
            break;
          }

          if (payload.claimedCount === 0) {
            setStatusMessage(
              retryFailed
                ? "没有可重试的失败切片"
                : "全部待处理切片已生成完成",
            );
            break;
          }

          if (retryFailed) {
            shouldContinue = payload.remainingFailed > 0;
          } else {
            shouldContinue = payload.remainingPending > 0;
          }
        }

        if (stopRef.current) {
          setStatusMessage("已停止继续处理；已完成批次不会回滚");
        }
      } catch {
        setStatusMessage("向量生成请求失败，请稍后重试");
      } finally {
        runningRef.current = false;
        setRunning(false);
        setStopRequested(false);
      }
    },
    [refreshStatsFromResponse],
  );

  function handleGenerateAll() {
    void runBatches(false);
  }

  function handleRetryFailed() {
    void runBatches(true);
  }

  function handleStop() {
    stopRef.current = true;
    setStopRequested(true);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs text-muted">
              <Link href="/knowledge" className="text-accent hover:underline">
                知识库管理
              </Link>
              <span className="mx-2">/</span>
              <span>向量生成</span>
            </p>
            <h1 className="mt-2 font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
              知识库向量生成
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              为已导入的法律文本切片生成1024维语义向量。
            </p>
          </div>
        </div>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6">
        {statsError && !stats ? (
          <div
            role="alert"
            className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-3"
          >
            <p className="text-sm text-[#7a3030]">{statsError}</p>
            <Link
              href="/knowledge/embeddings"
              className="mt-3 inline-flex h-9 items-center justify-center rounded-sm border border-[#d4b5b5] bg-white px-3 text-sm text-[#7a3030] hover:bg-[#f7f9fb]"
            >
              重新加载
            </Link>
          </div>
        ) : null}

        {stats ? <EmbeddingStatusSummary stats={stats} /> : null}

        <EmbeddingGenerationActions
          canGenerate={!!stats}
          running={running}
          pendingCount={stats?.pending ?? 0}
          failedCount={stats?.failed ?? 0}
          permissionMessage={null}
          statusMessage={statusMessage}
          onGenerateAll={handleGenerateAll}
          onRetryFailed={handleRetryFailed}
          onStop={handleStop}
        />

        <EmbeddingProgress
          batchesProcessed={batchesProcessed}
          completedChunks={completedChunks}
          remainingChunks={remainingChunks}
          running={running || stopRequested}
        />
      </div>
    </div>
  );
}
