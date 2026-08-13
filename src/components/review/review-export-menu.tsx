"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  parseFilenameFromContentDisposition,
} from "@/lib/files/content-disposition";
import {
  REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
} from "@/lib/review/review-export-query-names";

type Props = {
  taskId: string | null;
  disabled?: boolean;
};

type ExportErrorBody = {
  ok: false;
  code: string;
  message: string;
};

export function ReviewExportMenu({ taskId, disabled = false }: Props) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const wordLockRef = useRef(false);
  const pdfLockRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [wordExporting, setWordExporting] = useState(false);
  const [pdfExporting, setPdfExporting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );

  const busy = wordExporting || pdfExporting;
  const canOpenMenu = Boolean(taskId) && !disabled && !busy;

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function downloadExport(
    endpoint: string,
    fallbackFilename: string,
  ): Promise<void> {
    if (!taskId) return;

    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId }),
      cache: "no-store",
    });

    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || contentType.includes("application/json")) {
      const payload = (await response.json()) as ExportErrorBody;
      setError({
        code: payload.code ?? "REVIEW_EXPORT_DATA_UNAVAILABLE",
        message: payload.message ?? REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
      });
      return;
    }

    const blob = await response.blob();
    const filename =
      parseFilenameFromContentDisposition(
        response.headers.get("content-disposition"),
      ) ?? fallbackFilename;

    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }

  async function handleExportWord() {
    if (!taskId || wordLockRef.current || pdfLockRef.current) return;
    wordLockRef.current = true;
    setOpen(false);
    setError(null);
    setWordExporting(true);

    try {
      await downloadExport(
        "/api/review/export/word",
        "公平竞争初步审查报告.docx",
      );
    } catch {
      setError({
        code: "REVIEW_EXPORT_DATA_UNAVAILABLE",
        message: REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
      });
    } finally {
      wordLockRef.current = false;
      setWordExporting(false);
    }
  }

  async function handleExportPdf() {
    if (!taskId || wordLockRef.current || pdfLockRef.current) return;
    pdfLockRef.current = true;
    setOpen(false);
    setError(null);
    setPdfExporting(true);

    try {
      await downloadExport(
        "/api/review/export/pdf",
        "公平竞争初步审查报告.pdf",
      );
    } catch {
      setError({
        code: "REVIEW_EXPORT_DATA_UNAVAILABLE",
        message: REVIEW_EXPORT_DATA_UNAVAILABLE_MESSAGE,
      });
    } finally {
      pdfLockRef.current = false;
      setPdfExporting(false);
    }
  }

  let triggerLabel = "导出";
  if (wordExporting) {
    triggerLabel = "正在生成Word…";
  } else if (pdfExporting) {
    triggerLabel = "正在生成PDF…";
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        id={menuId}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={busy}
        disabled={!canOpenMenu}
        onClick={() => {
          if (!canOpenMenu) return;
          setOpen((current) => !current);
        }}
        className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-accent disabled:cursor-not-allowed disabled:opacity-60"
      >
        {triggerLabel}
      </button>

      {open ? (
        <div
          role="menu"
          aria-labelledby={menuId}
          className="absolute right-0 z-20 mt-1 min-w-36 rounded-sm border border-border bg-surface py-1 shadow-sm"
        >
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              void handleExportWord();
            }}
            className="block w-full px-3 py-2 text-left text-sm text-foreground hover:bg-[#f7f9fb] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {wordExporting ? "正在生成Word…" : "导出Word"}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              void handleExportPdf();
            }}
            className="block w-full px-3 py-2 text-left text-sm text-foreground hover:bg-[#f7f9fb] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pdfExporting ? "正在生成PDF…" : "导出PDF"}
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-2 rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2 text-xs text-[#7a3030]"
        >
          <p>{error.message}</p>
          <p className="mt-1">安全错误代码：{error.code}</p>
        </div>
      ) : null}
    </div>
  );
}
