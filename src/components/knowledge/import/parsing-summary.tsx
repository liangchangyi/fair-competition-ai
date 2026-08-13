import type { ChunkingResult } from "@/types/document-chunk";
import type { RegulationItem } from "@/types/knowledge";

type ParsingSummaryProps = {
  targetDocument: RegulationItem | null;
  fileName: string;
  result: ChunkingResult;
  duplicateChunkCount: number;
};

export function ParsingSummary({
  targetDocument,
  fileName,
  result,
  duplicateChunkCount,
}: ParsingSummaryProps) {
  const frontTitle = result.frontMatter?.title?.trim() || "（无）";
  const dbTitle = targetDocument?.name ?? "（未选择）";
  const titleMismatch =
    Boolean(result.frontMatter?.title?.trim()) &&
    Boolean(targetDocument?.name) &&
    result.frontMatter?.title?.trim() !== targetDocument?.name;

  return (
    <section className="rounded-sm border border-border bg-surface px-4 py-4">
      <h2 className="text-sm font-semibold tracking-wide text-foreground">
        解析结果摘要
      </h2>
      <dl className="mt-3 grid gap-2 text-sm leading-7 text-foreground sm:grid-cols-2">
        <div>目标数据库文档：{dbTitle}</div>
        <div>文件名称：{fileName}</div>
        <div>Front Matter标题：{frontTitle}</div>
        <div>原始字符数：{result.originalCharCount}</div>
        <div>规范化后字符数：{result.normalizedCharCount}</div>
        <div>识别章节数：{result.sectionCount}</div>
        <div>识别法条数：{result.articleCount}</div>
        <div>生成切片数：{result.chunks.length}</div>
        <div>重复切片数：{duplicateChunkCount}</div>
        <div>警告数量：{result.warnings.length}</div>
        <div>错误数量：{result.errors.length}</div>
      </dl>
      {titleMismatch ? (
        <p role="status" className="mt-3 text-sm text-[#7a5b20]">
          文件标题与目标文档名称不一致，请人工确认。
        </p>
      ) : null}
    </section>
  );
}
