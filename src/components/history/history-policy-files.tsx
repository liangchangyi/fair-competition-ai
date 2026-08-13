"use client";

import { useEffect, useRef, useState } from "react";
import {
  downloadPolicyFileViaApi,
  isPolicyFileClientDownloadError,
} from "@/lib/files/download-policy-file-client";
import type { PolicyFile, PolicyFileListResult } from "@/types/policy-file";

type HistoryPolicyFilesProps = {
  reviewTaskId: string;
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

export function HistoryPolicyFiles({ reviewTaskId }: HistoryPolicyFilesProps) {
  const [files, setFiles] = useState<PolicyFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const downloadLockRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setErrorCode(null);
      try {
        const response = await fetch(
          `/api/files/policy?reviewTaskId=${encodeURIComponent(reviewTaskId)}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          },
        );
        const payload = (await response.json()) as PolicyFileListResult;
        if (cancelled) return;
        if (!payload.ok) {
          setError(payload.message);
          setErrorCode(payload.code);
          return;
        }
        setFiles(payload.files);
      } catch {
        if (!cancelled) {
          setError("文件列表服务暂时不可用，请稍后重试。");
          setErrorCode("FILE_LIST_DATA_UNAVAILABLE");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reviewTaskId, reloadToken]);

  async function handleDownload(file: PolicyFile) {
    if (downloadLockRef.current || downloadingId !== null) {
      return;
    }

    downloadLockRef.current = true;
    setDownloadingId(file.id);
    setError(null);
    setErrorCode(null);
    try {
      await downloadPolicyFileViaApi({
        fileId: file.id,
        fallbackFilename: file.originalFilename,
      });
    } catch (caught: unknown) {
      if (isPolicyFileClientDownloadError(caught)) {
        setError(caught.message);
        setErrorCode(caught.code);
      } else {
        setError("文件下载失败，请稍后重试");
        setErrorCode("FILE_DOWNLOAD_FAILED");
      }
    } finally {
      downloadLockRef.current = false;
      setDownloadingId(null);
    }
  }

  return (
    <div>
      <h4 className="text-xs font-medium tracking-wide text-muted">关联文件</h4>
      {loading ? (
        <p className="mt-2 text-muted">正在加载关联文件…</p>
      ) : null}
      {error ? (
        <div className="mt-2 text-sm text-[#7a3030]">
          <p>{error}</p>
          {errorCode ? (
            <p className="mt-1 text-xs">安全错误代码：{errorCode}</p>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setReloadToken((current) => current + 1);
            }}
            className="mt-3 inline-flex h-8 items-center justify-center rounded-sm border border-[#d4b5b5] bg-white px-3 text-xs text-[#7a3030] hover:bg-[#f7f9fb]"
          >
            重新加载
          </button>
        </div>
      ) : null}
      {!loading && !error && files.length === 0 ? (
        <p className="mt-2 text-muted">暂无关联文件</p>
      ) : null}
      {files.length > 0 ? (
        <ul className="mt-2 space-y-3">
          {files.map((file) => (
            <li
              key={file.id}
              className="rounded-sm border border-border bg-background px-3 py-3"
            >
              <p>文件名：{file.originalFilename}</p>
              <p className="mt-1">文件类型：{file.fileExtension.toUpperCase()}</p>
              <p className="mt-1">大小：{formatBytes(file.sizeBytes)}</p>
              <p className="mt-1">
                上传时间：
                {new Date(file.createdAt).toLocaleString("zh-CN", {
                  hour12: false,
                })}
              </p>
              <p className="mt-1">
                上传状态：{formatUploadStatus(file.uploadStatus)}
              </p>
              <p className="mt-1">
                解析状态：{formatParseStatus(file.parseStatus)}
              </p>
              <button
                type="button"
                disabled={
                  downloadingId !== null || file.uploadStatus !== "uploaded"
                }
                aria-busy={downloadingId === file.id}
                onClick={() => {
                  void handleDownload(file);
                }}
                className="mt-2 inline-flex h-8 items-center justify-center rounded-sm border border-border bg-surface px-3 text-xs text-accent disabled:opacity-60"
              >
                {downloadingId === file.id ? "正在准备下载…" : "下载"}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
