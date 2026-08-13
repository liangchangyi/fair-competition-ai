import Link from "next/link";

type KnowledgeSearchEmptyStateProps = {
  variant: "no-vectors" | "no-results" | "idle";
};

export function KnowledgeSearchEmptyState({
  variant,
}: KnowledgeSearchEmptyStateProps) {
  if (variant === "no-vectors") {
    return (
      <div className="rounded-sm border border-dashed border-border bg-background px-4 py-8 text-center">
        <p className="text-sm leading-7 text-muted">
          知识库中尚无已完成的语义向量，请先进入“向量生成”页面完成处理。
        </p>
        <Link
          href="/knowledge/embeddings"
          className="mt-4 inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white"
        >
          前往向量生成
        </Link>
      </div>
    );
  }

  if (variant === "no-results") {
    return (
      <div className="rounded-sm border border-dashed border-border bg-background px-4 py-8 text-center">
        <p className="text-sm leading-7 text-muted">
          未找到达到当前相似度阈值的条文。可以适当降低阈值或调整问题表述。
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-sm border border-dashed border-border bg-background px-4 py-8 text-center">
      <p className="text-sm leading-7 text-muted">
        输入问题后点击“开始语义检索”，系统将返回语义相近的规范条文。
      </p>
    </div>
  );
}
