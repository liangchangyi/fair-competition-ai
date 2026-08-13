"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  downloadPolicyFileViaApi,
  isPolicyFileClientDownloadError,
} from "@/lib/files/download-policy-file-client";
import type {
  PolicyFile,
  PolicyFileDeleteResult,
  PolicyFileUploadResponse,
} from "@/types/policy-file";
import type { PolicyFileExtractTextResponse } from "@/types/policy-file-extraction";
import { isExtractablePolicyFileExtension } from "@/types/policy-file-extraction";

const ACCEPT =
  ".pdf,.doc,.docx,.txt,.md,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown";

const UNSUPPORTED_EXTRACT_MESSAGE =
  "文件已安全保存，当前版本暂不支持自动提取该格式正文。请手动粘贴政策文本。";

const PDF_OCR_UNSUPPORTED_MESSAGE =
  "该PDF未检测到文字层，当前版本暂不支持扫描件OCR。文件已安全保存，可手动粘贴正文。";

type UploadPhase = "idle" | "validating" | "uploading" | "saving";

type ExtractPhase = "idle" | "extracting" | "completed" | "unsupported";

export type ExtractedPolicyText = {
  fileId: string;
  filename: string;
  text: string;
  characterCount: number;
};

type PolicyFileUploadPanelProps = {
  reviewTaskId?: string | null;
  /** 审查提交中禁止发起新上传；不用于禁用文件选择器本身 */
  disabled?: boolean;
  onFileChange?: (file: PolicyFile | null) => void;
  /** TXT / Markdown / DOCX / PDF 正文提取成功后回调；由页面决定如何填入文本框 */
  onExtractedText?: (payload: ExtractedPolicyText) => void;
};

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadStatus(status: PolicyFile["uploadStatus"]): string {
  switch (status) {
    case "uploaded":
      return "已上传";
    case "pending":
      return "待上传";
    case "failed":
      return "上传失败";
    case "deleted":
      return "已删除";
    default:
      return status;
  }
}

function formatParseStatus(status: PolicyFile["parseStatus"]): string {
  switch (status) {
    case "not_started":
      return "尚未解析";
    case "pending":
      return "正在解析";
    case "completed":
      return "已解析";
    case "failed":
      return "解析失败";
    case "unsupported":
      return "暂不支持解析";
    default:
      return status;
  }
}

function phaseLabel(phase: UploadPhase): string | null {
  if (phase === "validating") return "正在验证文件…";
  if (phase === "uploading") return "正在上传…";
  if (phase === "saving") return "正在保存文件信息…";
  return null;
}

export function PolicyFileUploadPanel({
  reviewTaskId,
  disabled = false,
  onFileChange,
  onExtractedText,
}: PolicyFileUploadPanelProps) {
  const [fileMeta, setFileMeta] = useState<PolicyFile | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );
  const [busyAction, setBusyAction] = useState<"download" | "delete" | null>(
    null,
  );
  const [dragOver, setDragOver] = useState(false);
  const [extractPhase, setExtractPhase] = useState<ExtractPhase>("idle");
  const [unsupportedMessage, setUnsupportedMessage] = useState(
    UNSUPPORTED_EXTRACT_MESSAGE,
  );
  const [extractError, setExtractError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const uploadLockRef = useRef(false);
  const extractLockRef = useRef(false);
  const downloadLockRef = useRef(false);
  const deleteLockRef = useRef(false);

  const isUploading =
    phase === "validating" || phase === "uploading" || phase === "saving";
  const isExtracting = extractPhase === "extracting";
  const fileBusy = isUploading || isExtracting || busyAction !== null;

  function isSoftUnsupportedCode(code: string): boolean {
    return (
      code === "FILE_EXTRACT_UNSUPPORTED" ||
      code === "FILE_EXTRACT_TYPE_UNSUPPORTED" ||
      code === "FILE_EXTRACT_CONTENT_TYPE_MISMATCH" ||
      code === "FILE_EXTRACT_PDF_OCR_REQUIRED" ||
      code === "FILE_EXTRACT_RTF_UNSUPPORTED"
    );
  }

  async function extractPolicyText(file: PolicyFile) {
    // 仅用 extractLock 防并发提取；勿依赖 uploadLock——上传成功后的自动提取
    // 必须在释放 uploadLock 之后触发，否则会被静默跳过。
    if (extractLockRef.current) return;

    extractLockRef.current = true;
    setExtractError(null);
    setUnsupportedMessage(UNSUPPORTED_EXTRACT_MESSAGE);
    setExtractPhase("extracting");
    setFileMeta((current) =>
      current && current.id === file.id
        ? { ...current, parseStatus: "pending" }
        : current,
    );

    try {
      const response = await fetch(
        `/api/files/policy/${file.id}/extract-text`,
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        },
      );

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        setExtractPhase("idle");
        setExtractError({
          code: "FILE_EXTRACT_UNKNOWN_ERROR",
          message:
            response.status === 404
              ? "正文提取接口不可用，请刷新页面后重试。"
              : "文件已保存，但正文解析响应格式无效。",
        });
        setFileMeta((current) =>
          current && current.id === file.id
            ? { ...current, parseStatus: "failed" }
            : current,
        );
        return;
      }

      let payload: PolicyFileExtractTextResponse;
      try {
        payload = (await response.json()) as PolicyFileExtractTextResponse;
      } catch {
        setExtractPhase("idle");
        setExtractError({
          code: "FILE_EXTRACT_UNKNOWN_ERROR",
          message: "文件已保存，但正文解析响应格式无效。",
        });
        setFileMeta((current) =>
          current && current.id === file.id
            ? { ...current, parseStatus: "failed" }
            : current,
        );
        return;
      }

      if (!payload.ok) {
        const errorCode = payload.error.code;
        const errorMessage = payload.error.message;

        if (errorCode === "FILE_EXTRACT_DATA_UNAVAILABLE") {
          setExtractPhase("idle");
          setExtractError({ code: errorCode, message: errorMessage });
          setFileMeta((current) =>
            current && current.id === file.id
              ? { ...current, parseStatus: "not_started" }
              : current,
          );
          return;
        }

        // 提取失败不影响已上传成功的文件：文件仍保留，用户可手工粘贴；不回调填入文本框
        if (payload.file) {
          setFileMeta(payload.file);
          onFileChange?.(payload.file);
        } else {
          setFileMeta((current) =>
            current && current.id === file.id
              ? {
                  ...current,
                  parseStatus: isSoftUnsupportedCode(errorCode)
                    ? "unsupported"
                    : "failed",
                }
              : current,
          );
        }

        if (isSoftUnsupportedCode(errorCode)) {
          setUnsupportedMessage(
            errorCode === "FILE_EXTRACT_PDF_OCR_REQUIRED"
              ? PDF_OCR_UNSUPPORTED_MESSAGE
              : errorMessage || UNSUPPORTED_EXTRACT_MESSAGE,
          );
          setExtractPhase("unsupported");
          return;
        }

        setExtractPhase("idle");
        setExtractError({ code: errorCode, message: errorMessage });
        return;
      }

      // 使用接口返回的最新元数据刷新卡片（parse_status = completed）
      setFileMeta(payload.file);
      onFileChange?.(payload.file);
      setExtractPhase("completed");
      onExtractedText?.({
        fileId: payload.fileId,
        filename: payload.originalFilename,
        text: payload.text,
        characterCount: payload.characterCount,
      });
    } catch {
      setExtractPhase("idle");
      setExtractError({
        code: "FILE_EXTRACT_UNKNOWN_ERROR",
        message: "正文提取请求失败，请检查网络后重试",
      });
      setFileMeta((current) =>
        current && current.id === file.id
          ? { ...current, parseStatus: "failed" }
          : current,
      );
    } finally {
      extractLockRef.current = false;
    }
  }

  async function handleSelectedFile(file: File) {
    if (
      uploadLockRef.current ||
      extractLockRef.current ||
      isUploading ||
      isExtracting ||
      disabled
    ) {
      return;
    }

    uploadLockRef.current = true;
    setError(null);
    setExtractError(null);
    setUnsupportedMessage(UNSUPPORTED_EXTRACT_MESSAGE);
    setExtractPhase("idle");
    setPhase("validating");

    const formData = new FormData();
    formData.append("file", file);
    if (reviewTaskId) {
      formData.append("reviewTaskId", reviewTaskId);
    }

    let uploadedFile: PolicyFile | null = null;

    try {
      setPhase("uploading");
      const response = await fetch("/api/files/policy/upload", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
        cache: "no-store",
      });

      setPhase("saving");
      const payload = (await response.json()) as PolicyFileUploadResponse;

      if (!payload.ok) {
        setError({ code: payload.code, message: payload.message });
        setPhase("idle");
        return;
      }

      uploadedFile = payload.file;
      setFileMeta(payload.file);
      onFileChange?.(payload.file);
      setPhase("idle");
    } catch {
      setError({
        code: "FILE_UNKNOWN_ERROR",
        message: "文件上传失败，请检查网络后重试",
      });
      setPhase("idle");
    } finally {
      uploadLockRef.current = false;
    }

    // 必须在释放 uploadLock 之后再自动提取，否则 extract 入口会被静默跳过
    if (uploadedFile) {
      void extractPolicyText(uploadedFile);
    }
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (file) {
      void handleSelectedFile(file);
    }
    event.currentTarget.value = "";
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isUploading) setDragOver(true);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    if (isUploading || isExtracting || disabled) return;

    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleSelectedFile(file);
    }
  }

  async function handleDownload() {
    if (!fileMeta || busyAction || downloadLockRef.current || fileBusy) return;
    downloadLockRef.current = true;
    setBusyAction("download");
    setError(null);
    try {
      await downloadPolicyFileViaApi({
        fileId: fileMeta.id,
        fallbackFilename: fileMeta.originalFilename,
      });
    } catch (caught: unknown) {
      if (isPolicyFileClientDownloadError(caught)) {
        setError({ code: caught.code, message: caught.message });
      } else {
        setError({
          code: "FILE_DOWNLOAD_FAILED",
          message: "文件下载失败，请稍后重试",
        });
      }
    } finally {
      downloadLockRef.current = false;
      setBusyAction(null);
    }
  }

  async function handleDelete() {
    if (!fileMeta || busyAction || deleteLockRef.current || fileBusy) return;
    deleteLockRef.current = true;
    setBusyAction("delete");
    setError(null);
    try {
      const response = await fetch(
        `/api/files/policy/${fileMeta.id}/delete`,
        {
          method: "DELETE",
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      let payload: PolicyFileDeleteResult;
      try {
        payload = (await response.json()) as PolicyFileDeleteResult;
      } catch {
        setError({
          code: "FILE_DELETE_FAILED",
          message: "文件删除响应格式无效，请稍后重试",
        });
        return;
      }
      if (!payload.ok) {
        setError({ code: payload.code, message: payload.message });
        return;
      }
      setFileMeta(null);
      setExtractPhase("idle");
      setExtractError(null);
      onFileChange?.(null);
    } catch {
      setError({
        code: "FILE_DELETE_FAILED",
        message: "文件删除失败，请检查网络后重试",
      });
    } finally {
      deleteLockRef.current = false;
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-3" data-policy-file-upload-panel="true">
      <div>
        <p className="text-xs font-medium">上传政策文件</p>
        <p className="mt-1 text-xs leading-5 text-muted">
          支持 TXT、Markdown、DOCX 和带文字层 PDF。
          扫描版 PDF 暂不支持自动识别。
        </p>
      </div>

      <div
        data-policy-file-dropzone="true"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-sm border border-dashed px-4 py-5 text-center ${
          dragOver
            ? "border-accent bg-[#eef3f8]"
            : "border-border bg-[#f7f9fb]"
        } ${isUploading ? "opacity-60" : ""}`}
      >
        <p className="text-xs text-muted">拖拽文件到此处</p>
        <p className="mt-1 text-xs text-muted">
          PDF、DOC、DOCX、TXT、Markdown，最大20 MB
        </p>
      </div>

      <div>
        <p className="mb-2 text-xs text-muted">或者点击选择文件</p>
        <input
          type="file"
          accept={ACCEPT}
          disabled={fileBusy || disabled}
          onChange={handleFileInputChange}
          aria-busy={isUploading}
          aria-label="选择政策文件"
          data-policy-file-input="native"
          className="block w-full cursor-pointer rounded-sm border border-border bg-background text-sm text-foreground file:mr-4 file:cursor-pointer file:rounded-sm file:border-0 file:bg-accent file:px-4 file:py-2 file:text-sm file:font-medium file:text-white disabled:cursor-not-allowed disabled:opacity-60"
        />
        <p className="mt-1.5 text-xs text-muted">
          文件控件状态：
          {fileBusy || disabled ? "已禁用（处理中）" : "可选择"}
        </p>
      </div>

      {phaseLabel(phase) ? (
        <p role="status" className="text-sm text-accent">
          {phaseLabel(phase)}
        </p>
      ) : null}

      {isExtracting ? (
        <p role="status" className="text-sm text-accent">
          正在提取正文…
        </p>
      ) : null}

      {extractPhase === "unsupported" ? (
        <p role="status" className="text-sm text-muted">
          {unsupportedMessage}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
        >
          <p>{error.message}</p>
          <p className="mt-1 text-xs">安全错误代码：{error.code}</p>
        </div>
      ) : null}

      {extractError ? (
        <div
          role="alert"
          className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
        >
          <p>{extractError.message}</p>
          <p className="mt-1 text-xs">
            安全错误代码：{extractError.code}。文件已保存，可手动粘贴政策文本。
          </p>
        </div>
      ) : null}

      {fileMeta ? (
        <dl className="rounded-sm border border-border bg-background px-3 py-3 text-sm leading-7 text-foreground">
          <div>文件名：{fileMeta.originalFilename}</div>
          <div>文件类型：{fileMeta.fileExtension.toUpperCase()}</div>
          <div>文件大小：{formatBytes(fileMeta.sizeBytes)}</div>
          <div>
            上传时间：
            {new Date(fileMeta.createdAt).toLocaleString("zh-CN", {
              hour12: false,
            })}
          </div>
          <div>上传状态：{formatUploadStatus(fileMeta.uploadStatus)}</div>
          <div>解析状态：{formatParseStatus(fileMeta.parseStatus)}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {isExtractablePolicyFileExtension(fileMeta.fileExtension) ? (
              <button
                type="button"
                onClick={() => {
                  void extractPolicyText(fileMeta);
                }}
                disabled={
                  fileBusy || fileMeta.uploadStatus !== "uploaded"
                }
                aria-busy={isExtracting}
                className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-surface px-3 text-xs font-medium text-accent disabled:opacity-60"
              >
                {isExtracting ? "正在提取正文…" : "重新提取正文"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                void handleDownload();
              }}
              disabled={
                fileBusy || fileMeta.uploadStatus !== "uploaded"
              }
              aria-busy={busyAction === "download"}
              className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-surface px-3 text-xs font-medium text-accent disabled:opacity-60"
            >
              {busyAction === "download" ? "正在准备下载…" : "下载"}
            </button>
            <button
              type="button"
              onClick={() => {
                void handleDelete();
              }}
              disabled={fileBusy}
              aria-busy={busyAction === "delete"}
              className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-surface px-3 text-xs font-medium text-[#7a3030] disabled:opacity-60"
            >
              {busyAction === "delete" ? "正在删除…" : "删除"}
            </button>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
