"use client";

import type { RegulationItem } from "@/types/knowledge";

type DocumentSelectorProps = {
  documents: readonly RegulationItem[];
  documentsError: string | null;
  selectedId: string;
  onChange: (id: string) => void;
  disabled?: boolean;
};

export function DocumentSelector({
  documents,
  documentsError,
  selectedId,
  onChange,
  disabled = false,
}: DocumentSelectorProps) {
  if (documentsError) {
    return (
      <div
        role="alert"
        className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
      >
        <p>{documentsError}</p>
        <a
          href="/knowledge/import"
          className="mt-2 inline-flex underline hover:no-underline"
        >
          重新加载
        </a>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <p role="status" className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-sm text-muted">
        数据库中暂无可关联的规范文件，请先在知识库中建立文档记录。
      </p>
    );
  }

  return (
    <div>
      <label
        htmlFor="import-target-document"
        className="text-xs font-medium tracking-wide text-foreground"
      >
        目标文档
      </label>
      <select
        id="import-target-document"
        value={selectedId}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
      >
        <option value="">请选择目标文档</option>
        {documents.map((doc) => (
          <option key={doc.id} value={doc.id}>
            {doc.name} · {doc.fileType} · {doc.effectStatus}
          </option>
        ))}
      </select>
      <p className="mt-2 text-xs leading-5 text-muted">
        后续真实导入时，切片将关联到该文档。本次仅读取，不会修改文档记录。
      </p>
    </div>
  );
}
