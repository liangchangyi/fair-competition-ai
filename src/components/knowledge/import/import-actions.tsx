"use client";

import Link from "next/link";
import type { ImportDocumentChunksSuccess } from "@/types/document-chunk";

type ImportActionsProps = {
  hasErrors: boolean;
  hasParsed: boolean;
  canImport: boolean;
  importing: boolean;
  imported: boolean;
  importMessage: string | null;
  importSuccess: ImportDocumentChunksSuccess | null;
  onImport: () => void;
  onContinue: () => void;
  onRefreshCount: () => void;
};

export function ImportActions({
  hasErrors,
  hasParsed,
  canImport,
  importing,
  imported,
  importMessage,
  importSuccess,
  onImport,
  onContinue,
  onRefreshCount,
}: ImportActionsProps) {
  const previewPassed = hasParsed && !hasErrors;
  const buttonDisabled =
    !previewPassed || !canImport || importing || imported;

  let buttonLabel = "确认导入数据库";
  if (importing) {
    buttonLabel = "正在导入…";
  } else if (imported) {
    buttonLabel = "已导入";
  }

  return (
    <div className="space-y-4 rounded-sm border border-border bg-surface px-4 py-4">
      <p className="text-xs leading-6 text-muted">
        原始文件不会上传服务器，系统只会提交人工核验后的结构化文本切片。
      </p>
      <p className="text-xs leading-6 text-muted">
        导入后的切片尚未生成Embedding，目前不能用于向量检索。
      </p>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          disabled={buttonDisabled}
          aria-busy={importing}
          onClick={onImport}
          className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-[#d9e0e8] disabled:text-muted"
        >
          {buttonLabel}
        </button>
        {!canImport ? (
          <p className="text-sm leading-6 text-[#7a5b20]">
            当前账号没有知识库导入权限。
          </p>
        ) : (
          <p className="text-sm leading-6 text-muted">
            请先完成切片人工核验后再导入。
          </p>
        )}
      </div>

      {previewPassed && canImport && !imported ? (
        <p role="status" className="text-sm text-[#2f5d3a]">
          切片预览通过，可以进入下一阶段。
        </p>
      ) : null}

      {hasParsed && hasErrors ? (
        <p role="status" className="text-sm text-[#7a3030]">
          存在错误，当前不可进入可导入状态。
        </p>
      ) : null}

      {importMessage ? (
        <p
          role="status"
          className={
            importSuccess
              ? "text-sm text-[#2f5d3a]"
              : "text-sm text-[#7a3030]"
          }
        >
          {importMessage}
        </p>
      ) : null}

      {importSuccess ? (
        <div className="rounded-sm border border-[#b7c9b5] bg-[#eef5ee] px-3 py-3 text-sm leading-7 text-[#2f5d3a]">
          <p className="font-medium">导入成功</p>
          <p>目标文档：{importSuccess.documentTitle}</p>
          <p>已写入切片：{importSuccess.insertedCount}条</p>
          <p>
            切片范围：{importSuccess.firstChunkIndex}—
            {importSuccess.lastChunkIndex}
          </p>
          <p>向量状态：等待生成</p>
          <p>该文档当前切片数量：{importSuccess.documentChunkCount}</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/knowledge"
              className="inline-flex h-9 items-center justify-center rounded-sm bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover"
            >
              返回知识库
            </Link>
            <button
              type="button"
              onClick={onContinue}
              className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-foreground hover:bg-white"
            >
              继续导入其他文件
            </button>
            <button
              type="button"
              onClick={onRefreshCount}
              className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-foreground hover:bg-white"
            >
              查看数据库切片数量
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
