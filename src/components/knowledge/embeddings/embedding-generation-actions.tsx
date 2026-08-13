type EmbeddingGenerationActionsProps = {
  canGenerate: boolean;
  running: boolean;
  pendingCount: number;
  failedCount: number;
  permissionMessage: string | null;
  statusMessage: string | null;
  onGenerateAll: () => void;
  onRetryFailed: () => void;
  onStop: () => void;
};

export function EmbeddingGenerationActions({
  canGenerate,
  running,
  pendingCount,
  failedCount,
  permissionMessage,
  statusMessage,
  onGenerateAll,
  onRetryFailed,
  onStop,
}: EmbeddingGenerationActionsProps) {
  const generateDisabled = !canGenerate || running || pendingCount === 0;
  const retryDisabled = !canGenerate || running || failedCount === 0;

  return (
    <div className="space-y-4 rounded-sm border border-border bg-surface px-4 py-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-sm border border-border bg-background px-3 py-2.5">
          <p className="text-xs text-muted">模型</p>
          <p className="mt-1 text-sm text-foreground">text-embedding-v4</p>
        </div>
        <div className="rounded-sm border border-border bg-background px-3 py-2.5">
          <p className="text-xs text-muted">维度 / 批次上限</p>
          <p className="mt-1 text-sm text-foreground">1024 / 每批最多10条</p>
        </div>
      </div>

      {permissionMessage ? (
        <p role="note" className="text-sm leading-6 text-[#7a5b20]">
          {permissionMessage}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onGenerateAll}
          disabled={generateDisabled}
          aria-busy={running}
          className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {running ? "正在生成向量…" : "生成全部待处理向量"}
        </button>

        <button
          type="button"
          onClick={onRetryFailed}
          disabled={retryDisabled}
          aria-busy={running}
          className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {running ? "正在生成向量…" : "重试失败切片"}
        </button>

        {running ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex h-10 items-center justify-center rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 text-sm font-medium text-[#7a3030] hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7a3030]"
          >
            停止继续处理
          </button>
        ) : null}
      </div>

      {statusMessage ? (
        <p role="status" className="text-sm leading-6 text-accent">
          {statusMessage}
        </p>
      ) : null}
    </div>
  );
}
