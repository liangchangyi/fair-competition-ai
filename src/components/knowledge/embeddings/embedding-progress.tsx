type EmbeddingProgressProps = {
  batchesProcessed: number;
  completedChunks: number;
  remainingChunks: number;
  running: boolean;
};

export function EmbeddingProgress({
  batchesProcessed,
  completedChunks,
  remainingChunks,
  running,
}: EmbeddingProgressProps) {
  if (batchesProcessed === 0 && !running) {
    return null;
  }

  return (
    <div
      role="status"
      className="rounded-sm border border-border bg-background px-4 py-3"
    >
      <h3 className="text-sm font-medium text-foreground">生成进度</h3>
      <dl className="mt-3 grid gap-2 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted">已处理批次</dt>
          <dd className="mt-1 text-sm text-foreground">{batchesProcessed}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">已完成切片</dt>
          <dd className="mt-1 text-sm text-foreground">{completedChunks}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">剩余切片</dt>
          <dd className="mt-1 text-sm text-foreground">{remainingChunks}</dd>
        </div>
      </dl>
      {running ? (
        <p className="mt-3 text-xs leading-6 text-muted">
          正在按每批最多10条处理，请勿关闭页面。
        </p>
      ) : null}
    </div>
  );
}
