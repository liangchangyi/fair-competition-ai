import type { KnowledgeSearchFilterOptions } from "@/types/knowledge-search";

type KnowledgeSearchFiltersProps = {
  documentId: string;
  documentType: string;
  validityStatus: string;
  includeRepealed: boolean;
  disabled: boolean;
  options: KnowledgeSearchFilterOptions;
  onDocumentIdChange: (value: string) => void;
  onDocumentTypeChange: (value: string) => void;
  onValidityStatusChange: (value: string) => void;
  onIncludeRepealedChange: (value: boolean) => void;
};

export function KnowledgeSearchFiltersPanel({
  documentId,
  documentType,
  validityStatus,
  includeRepealed,
  disabled,
  options,
  onDocumentIdChange,
  onDocumentTypeChange,
  onValidityStatusChange,
  onIncludeRepealedChange,
}: KnowledgeSearchFiltersProps) {
  return (
    <div className="grid gap-4 rounded-sm border border-border bg-surface px-4 py-4 sm:grid-cols-2">
      <label className="block text-sm">
        <span className="text-xs text-muted">指定文档</span>
        <select
          value={documentId}
          disabled={disabled}
          onChange={(event) => onDocumentIdChange(event.target.value)}
          className="mt-2 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">全部文档</option>
          {options.documents.map((document) => (
            <option key={document.id} value={document.id}>
              {document.title}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm">
        <span className="text-xs text-muted">文档类型</span>
        <select
          value={documentType}
          disabled={disabled}
          onChange={(event) => onDocumentTypeChange(event.target.value)}
          className="mt-2 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">全部类型</option>
          {options.documentTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm">
        <span className="text-xs text-muted">效力状态</span>
        <select
          value={validityStatus}
          disabled={disabled}
          onChange={(event) => onValidityStatusChange(event.target.value)}
          className="mt-2 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">全部状态</option>
          {options.validityStatuses.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 self-end text-sm text-foreground">
        <input
          type="checkbox"
          checked={includeRepealed}
          disabled={disabled}
          onChange={(event) => onIncludeRepealedChange(event.target.checked)}
          className="h-4 w-4 rounded-sm border border-border"
        />
        包含已废止文件
      </label>
    </div>
  );
}
