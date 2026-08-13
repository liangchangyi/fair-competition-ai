"use client";

import { useRef } from "react";

export const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;

const ACCEPT = ".md,.markdown,.txt,text/markdown,text/plain";

type LocalFilePickerProps = {
  disabled?: boolean;
  fileName: string | null;
  fileSize: number | null;
  fileTypeLabel: string | null;
  oversize: boolean;
  error: string | null;
  onFileChosen: (file: File) => void;
  onClear: () => void;
};

export function LocalFilePicker({
  disabled,
  fileName,
  fileSize,
  fileTypeLabel,
  oversize,
  error,
  onFileChosen,
  onClear,
}: LocalFilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-3">
      <div className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-center">
        <p className="text-sm text-foreground">选择Markdown或TXT法律文本</p>
        <p className="mt-1 text-xs text-muted">
          支持 .md / .markdown / .txt，单文件最大 5MB。不支持 PDF、Word 或扫描件。
        </p>
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="mt-4 inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          选择文件
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              onFileChosen(file);
            }
          }}
        />
      </div>

      {fileName ? (
        <dl className="rounded-sm border border-border bg-surface px-3 py-3 text-sm leading-7 text-foreground">
          <div>文件名：{fileName}</div>
          <div>
            文件大小：
            {fileSize !== null ? formatBytes(fileSize) : "未知"}
            {oversize ? "（超过 5MB 限制）" : ""}
          </div>
          <div>文件类型：{fileTypeLabel ?? "未知"}</div>
          <button
            type="button"
            onClick={onClear}
            className="mt-2 text-xs text-accent underline-offset-2 hover:underline"
          >
            清除所选文件
          </button>
        </dl>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-[#7a3030]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function formatBytes(size: number): string {
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}
