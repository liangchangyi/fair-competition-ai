"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { importDocumentChunks } from "@/app/knowledge/import/actions";
import { parseLegalMarkdown } from "@/lib/knowledge/legal-markdown-parser";
import type {
  ChunkingResult,
  ImportDocumentChunksSuccess,
} from "@/types/document-chunk";
import type { RegulationItem } from "@/types/knowledge";
import { ChunkPreviewList } from "./chunk-preview-list";
import { DocumentSelector } from "./document-selector";
import { ImportActions } from "./import-actions";
import { ImportStepper } from "./import-stepper";
import { LocalFilePicker, IMPORT_MAX_FILE_BYTES } from "./local-file-picker";
import { ParsingAlerts } from "./parsing-alerts";
import { ParsingSummary } from "./parsing-summary";

type KnowledgeImportWorkspaceProps = {
  documents: readonly RegulationItem[];
  documentsError: string | null;
  canImport: boolean;
  initialChunkCounts: Record<string, number>;
  chunkCountsAvailable: boolean;
  chunkCountsError: string | null;
};

function isSupportedFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith(".md") ||
    lower.endsWith(".markdown") ||
    lower.endsWith(".txt")
  );
}

export function KnowledgeImportWorkspace({
  documents,
  documentsError,
  canImport,
  initialChunkCounts,
  chunkCountsAvailable,
  chunkCountsError,
}: KnowledgeImportWorkspaceProps) {
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [fileTypeLabel, setFileTypeLabel] = useState<string | null>(null);
  const [oversize, setOversize] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<ChunkingResult | null>(null);
  const [chunkCounts, setChunkCounts] =
    useState<Record<string, number>>(initialChunkCounts);
  const [countsAvailable, setCountsAvailable] = useState(chunkCountsAvailable);
  const [importing, startImportTransition] = useTransition();
  const importLockRef = useRef(false);
  const [imported, setImported] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] =
    useState<ImportDocumentChunksSuccess | null>(null);

  const selectedDocument =
    documents.find((item) => item.id === selectedDocumentId) ?? null;

  const existingChunkCount =
    countsAvailable && selectedDocumentId
      ? (chunkCounts[selectedDocumentId] ?? 0)
      : null;

  const currentStep = useMemo((): 1 | 2 | 3 | 4 => {
    if (!selectedDocumentId) return 1;
    if (!fileName || !result) return 2;
    if (result.errors.length > 0) return 3;
    return 4;
  }, [selectedDocumentId, fileName, result]);

  const duplicateChunkCount = useMemo(() => {
    if (!result) return 0;
    return result.chunks.filter((chunk) =>
      chunk.warningMessages.some((message) => message.includes("重复")),
    ).length;
  }, [result]);

  const lockControls = importing;

  useEffect(() => {
    if (!importing) {
      importLockRef.current = false;
    }
  }, [importing]);

  function clearImportState() {
    setImported(false);
    setImportMessage(null);
    setImportSuccess(null);
  }

  async function handleFileChosen(file: File) {
    if (lockControls) return;
    clearImportState();
    setFileError(null);
    setResult(null);
    setFileName(file.name);
    setFileSize(file.size);
    setFileTypeLabel(file.type || guessTypeLabel(file.name));
    setOversize(file.size > IMPORT_MAX_FILE_BYTES);

    const localErrors: ChunkingResult["errors"] = [];

    if (!selectedDocumentId) {
      localErrors.push({
        code: "NO_TARGET_DOCUMENT",
        message: "没有选择目标文档",
      });
    }

    if (!isSupportedFileName(file.name)) {
      localErrors.push({
        code: "UNSUPPORTED_TYPE",
        message: "文件类型不支持",
      });
      setFileError("文件类型不支持");
      setResult({
        ok: false,
        frontMatter: null,
        hasFrontMatter: false,
        bodyText: "",
        originalCharCount: 0,
        normalizedCharCount: 0,
        sectionCount: 0,
        articleCount: 0,
        chunks: [],
        warnings: [],
        errors: localErrors,
      });
      return;
    }

    if (file.size > IMPORT_MAX_FILE_BYTES) {
      localErrors.push({
        code: "FILE_TOO_LARGE",
        message: "文件超过5MB",
      });
      setFileError("文件超过5MB");
      setResult({
        ok: false,
        frontMatter: null,
        hasFrontMatter: false,
        bodyText: "",
        originalCharCount: 0,
        normalizedCharCount: 0,
        sectionCount: 0,
        articleCount: 0,
        chunks: [],
        warnings: [],
        errors: localErrors,
      });
      return;
    }

    setParsing(true);
    try {
      const text = await file.text();
      setRawText(text);
      const target =
        documents.find((item) => item.id === selectedDocumentId) ?? null;
      const parsed = await parseLegalMarkdown({
        fileName: file.name,
        rawText: text,
        targetDocumentTitle: target?.name ?? null,
      });

      const mergedErrors = [...localErrors, ...parsed.errors];
      setResult({
        ...parsed,
        ok: mergedErrors.length === 0,
        errors: mergedErrors,
      });
    } catch {
      setRawText(null);
      setFileError("读取或解析文件失败");
      setResult({
        ok: false,
        frontMatter: null,
        hasFrontMatter: false,
        bodyText: "",
        originalCharCount: 0,
        normalizedCharCount: 0,
        sectionCount: 0,
        articleCount: 0,
        chunks: [],
        warnings: [],
        errors: [
          ...localErrors,
          { code: "UNKNOWN", message: "读取或解析文件失败" },
        ],
      });
    } finally {
      setParsing(false);
    }
  }

  async function reparseWithDocument(
    documentId: string,
    text: string,
    name: string,
  ) {
    const target = documents.find((item) => item.id === documentId) ?? null;
    const localErrors: ChunkingResult["errors"] = [];
    if (!documentId) {
      localErrors.push({
        code: "NO_TARGET_DOCUMENT",
        message: "没有选择目标文档",
      });
    }
    setParsing(true);
    try {
      const parsed = await parseLegalMarkdown({
        fileName: name,
        rawText: text,
        targetDocumentTitle: target?.name ?? null,
      });
      const mergedErrors = [...localErrors, ...parsed.errors];
      setResult({
        ...parsed,
        ok: mergedErrors.length === 0,
        errors: mergedErrors,
      });
    } finally {
      setParsing(false);
    }
  }

  function handleClearFile() {
    if (lockControls) return;
    clearImportState();
    setFileName(null);
    setFileSize(null);
    setFileTypeLabel(null);
    setOversize(false);
    setFileError(null);
    setRawText(null);
    setResult(null);
  }

  function handleImport() {
    if (
      !result ||
      result.errors.length > 0 ||
      !canImport ||
      !selectedDocumentId ||
      importing ||
      importLockRef.current
    ) {
      return;
    }

    importLockRef.current = true;

    startImportTransition(async () => {
      setImportMessage(null);
      const response = await importDocumentChunks({
        documentId: selectedDocumentId,
        chunks: result.chunks.map((chunk) => ({
          chunkIndex: chunk.chunkIndex,
          sectionTitle: chunk.sectionTitle,
          sectionPath: chunk.sectionPath,
          articleNumber: chunk.articleNumber,
          paragraphNumber: chunk.paragraphNumber,
          content: chunk.content,
          previewContentHash: chunk.contentHash,
          sourcePageStart: chunk.sourcePageStart,
          sourcePageEnd: chunk.sourcePageEnd,
          tokenCount: chunk.tokenCount,
          metadata: chunk.metadata,
        })),
      });

      if (!response.ok) {
        setImported(false);
        setImportSuccess(null);
        setImportMessage(response.message);
        return;
      }

      setImported(true);
      setImportSuccess(response);
      setImportMessage(null);
      setCountsAvailable(true);
      setChunkCounts((prev) => ({
        ...prev,
        [selectedDocumentId]: response.documentChunkCount,
      }));
    });
  }

  function handleContinue() {
    clearImportState();
    handleClearFile();
  }

  function handleRefreshCount() {
    if (importSuccess) {
      setChunkCounts((prev) => ({
        ...prev,
        [selectedDocumentId]: importSuccess.documentChunkCount,
      }));
      setImportMessage(
        `目标文档当前切片数量：${importSuccess.documentChunkCount}`,
      );
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
              导入法律知识文件
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              在写入知识库前，对Markdown或TXT法律文本进行本地解析、按条切分和人工核验。
            </p>
            <p role="note" className="mt-2 text-xs leading-6 text-[#7a5b20]">
              当前文件仅在浏览器本地处理；确认导入时只会提交结构化文本切片，不会上传原始文件。
            </p>
          </div>
          <Link
            href="/knowledge"
            className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            返回知识库
          </Link>
        </div>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6">
        <ImportStepper currentStep={currentStep} />

        <section className="space-y-3 rounded-sm border border-border bg-surface px-4 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            1. 选择目标文档
          </h2>
          <DocumentSelector
            documents={documents}
            documentsError={documentsError}
            selectedId={selectedDocumentId}
            disabled={lockControls}
            onChange={(id) => {
              if (lockControls) return;
              clearImportState();
              setSelectedDocumentId(id);
              if (rawText && fileName) {
                void reparseWithDocument(id, rawText, fileName);
              } else {
                setResult(null);
              }
            }}
          />
          {selectedDocumentId ? (
            <p className="text-xs leading-6 text-muted">
              {existingChunkCount === null
                ? `分块数：暂不可用${chunkCountsError ? `（${chunkCountsError}）` : ""}`
                : `目标文档当前已有切片：${existingChunkCount}条`}
              {existingChunkCount !== null &&
              result &&
              result.errors.length === 0
                ? `；本次预计新增：${result.chunks.length}条`
                : ""}
            </p>
          ) : null}
          {chunkCountsError && !selectedDocumentId ? (
            <p role="alert" className="text-xs leading-6 text-[#7a3030]">
              {chunkCountsError}
              <Link
                href="/knowledge/import"
                className="ml-2 underline hover:no-underline"
              >
                重新加载
              </Link>
            </p>
          ) : null}
        </section>

        <section className="space-y-3 rounded-sm border border-border bg-surface px-4 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            2. 选择本地文件
          </h2>
          <LocalFilePicker
            disabled={
              lockControls ||
              Boolean(documentsError) ||
              documents.length === 0
            }
            fileName={fileName}
            fileSize={fileSize}
            fileTypeLabel={fileTypeLabel}
            oversize={oversize}
            error={fileError}
            onFileChosen={(file) => {
              void handleFileChosen(file);
            }}
            onClear={handleClearFile}
          />
          {parsing ? (
            <p className="text-sm text-muted">正在本地解析…</p>
          ) : null}
        </section>

        {result ? (
          <>
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                3. 检查解析结果
              </h2>
              <ParsingSummary
                targetDocument={selectedDocument}
                fileName={fileName ?? ""}
                result={result}
                duplicateChunkCount={duplicateChunkCount}
              />
              <ParsingAlerts
                errors={result.errors}
                warnings={result.warnings}
              />
            </section>

            <section className="space-y-3">
              <h2 className="sr-only">4. 预览文本切片</h2>
              <ChunkPreviewList chunks={result.chunks} />
            </section>

            <ImportActions
              hasErrors={result.errors.length > 0}
              hasParsed
              canImport={canImport}
              importing={importing}
              imported={imported}
              importMessage={importMessage}
              importSuccess={importSuccess}
              onImport={handleImport}
              onContinue={handleContinue}
              onRefreshCount={handleRefreshCount}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

function guessTypeLabel(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return "Markdown";
  }
  if (lower.endsWith(".txt")) {
    return "纯文本";
  }
  return "未知";
}
