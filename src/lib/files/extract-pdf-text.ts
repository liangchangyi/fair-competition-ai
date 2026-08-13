import "server-only";

type PdfTextItem = {
  str: string;
  hasEOL?: boolean;
};

type PdfTextContentItem = PdfTextItem | { type?: string };

export const MAX_PDF_EXTRACT_PAGES = 100;
export const MIN_PDF_EFFECTIVE_CHARS = 20;

export type PdfExtractFailureCode =
  | "FILE_EXTRACT_PDF_INVALID"
  | "FILE_EXTRACT_PDF_PASSWORD_REQUIRED"
  | "FILE_EXTRACT_PDF_TOO_MANY_PAGES"
  | "FILE_EXTRACT_PDF_OCR_REQUIRED"
  | "FILE_EXTRACT_UNKNOWN_ERROR";

export class PdfTextExtractError extends Error {
  readonly code: PdfExtractFailureCode;

  constructor(code: PdfExtractFailureCode, message: string) {
    super(message);
    this.name = "PdfTextExtractError";
    this.code = code;
  }
}

export type PdfTextExtractResult = {
  text: string;
  pageCount: number;
  pagesWithoutText: number;
  effectiveCharacterCount: number;
};

function isTextItem(item: PdfTextContentItem): item is PdfTextItem {
  return "str" in item && typeof item.str === "string";
}

/**
 * 合并单页文字项：保留 hasEOL 换行，拉丁字母相邻时补空格，不压缩成一行。
 */
export function joinPdfPageTextItems(
  items: ReadonlyArray<PdfTextContentItem>,
): string {
  let text = "";

  for (const item of items) {
    if (!isTextItem(item)) {
      continue;
    }

    const chunk = item.str;
    if (chunk.length > 0) {
      if (
        text.length > 0 &&
        !text.endsWith("\n") &&
        !text.endsWith(" ") &&
        !chunk.startsWith(" ") &&
        !chunk.startsWith("\n")
      ) {
        const prev = text[text.length - 1] ?? "";
        const next = chunk[0] ?? "";
        // 拉丁/数字相邻时补空格；中文等直接拼接
        if (/[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next)) {
          text += " ";
        }
      }
      text += chunk;
    }

    if (item.hasEOL) {
      text += "\n";
    }
  }

  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}

function mapPdfJsError(error: unknown): PdfTextExtractError {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: unknown }).name ?? "")
      : "";
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const combined = `${name} ${message}`.toLowerCase();

  if (
    name === "PasswordException" ||
    combined.includes("password") ||
    combined.includes("encrypted")
  ) {
    return new PdfTextExtractError(
      "FILE_EXTRACT_PDF_PASSWORD_REQUIRED",
      "该PDF受密码保护，请提供无密码的政策文件后重新上传",
    );
  }

  if (
    name === "InvalidPDFException" ||
    name === "FormatError" ||
    name === "UnexpectedResponseException" ||
    combined.includes("invalid pdf") ||
    combined.includes("invalidpdf")
  ) {
    return new PdfTextExtractError(
      "FILE_EXTRACT_PDF_INVALID",
      "无法读取该PDF文件，文件可能已损坏或格式无效",
    );
  }

  return new PdfTextExtractError(
    "FILE_EXTRACT_UNKNOWN_ERROR",
    "文件已保存，但正文解析发生未知异常。",
  );
}

/**
 * 使用 PDF.js legacy Node 入口提取文字层纯文本。
 * 不渲染页面、不提取图片、不执行脚本，不调用 OCR。
 */
export async function extractPdfPlainText(
  bytes: Uint8Array,
): Promise<PdfTextExtractResult> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // 使用独立 Uint8Array 拷贝，避免 Node Buffer 视图导致 PDF.js 解析异常
  const data = Uint8Array.from(bytes);

  let pdf;
  try {
    const loadingTask = pdfjs.getDocument({
      data,
      // Node 侧仅读取文字层，不渲染页面
      useSystemFonts: true,
    });
    pdf = await loadingTask.promise;
  } catch (error: unknown) {
    throw mapPdfJsError(error);
  }

  try {
    const pageCount = pdf.numPages;
    if (pageCount > MAX_PDF_EXTRACT_PAGES) {
      throw new PdfTextExtractError(
        "FILE_EXTRACT_PDF_TOO_MANY_PAGES",
        "PDF页数超过100页，请拆分后重新上传",
      );
    }

    const pageTexts: string[] = [];
    let pagesWithoutText = 0;

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      try {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const pageText = joinPdfPageTextItems(
          content.items as PdfTextContentItem[],
        );
        const pageEffective = pageText.replace(/\s/g, "").length;
        if (pageEffective === 0) {
          pagesWithoutText += 1;
        }
        pageTexts.push(pageText.trimEnd());
      } catch (error: unknown) {
        // 单页失败仍视为损坏/无法提取
        throw mapPdfJsError(error);
      }
    }

    const text = pageTexts.join("\n\n").trim();
    const effectiveCharacterCount = text.replace(/\s/g, "").length;
    const mostlyBlankPages =
      pageCount > 0 && pagesWithoutText / pageCount >= 0.8;

    if (effectiveCharacterCount < MIN_PDF_EFFECTIVE_CHARS || mostlyBlankPages) {
      throw new PdfTextExtractError(
        "FILE_EXTRACT_PDF_OCR_REQUIRED",
        "该PDF可能是扫描件，未检测到可提取的文字层，后续需要使用OCR识别。",
      );
    }

    return {
      text,
      pageCount,
      pagesWithoutText,
      effectiveCharacterCount,
    };
  } finally {
    try {
      await pdf.cleanup();
    } catch {
      // ignore cleanup errors
    }
  }
}
