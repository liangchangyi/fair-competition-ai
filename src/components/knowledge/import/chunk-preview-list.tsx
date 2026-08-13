import type { DocumentChunkDraft } from "@/types/document-chunk";
import { ChunkPreviewCard } from "./chunk-preview-card";

type ChunkPreviewListProps = {
  chunks: readonly DocumentChunkDraft[];
};

export function ChunkPreviewList({ chunks }: ChunkPreviewListProps) {
  if (chunks.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-sm text-muted">
        暂无切片可预览。
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold tracking-wide text-foreground">
        文本切片预览
      </h2>
      <ul className="space-y-3">
        {chunks.map((chunk) => (
          <li key={chunk.chunkIndex}>
            <ChunkPreviewCard chunk={chunk} />
          </li>
        ))}
      </ul>
    </div>
  );
}
