import { sha256Hex } from "@/lib/knowledge/content-hash";
import { normalizeLegalText } from "@/lib/knowledge/normalize-legal-text";
import type {
  ChunkingError,
  ChunkingResult,
  ChunkingWarning,
  DocumentChunkDraft,
  LegalDocumentFrontMatter,
  ParseLegalMarkdownInput,
} from "@/types/document-chunk";

/** 行首或 Markdown 标题行的法条编号 */
const ARTICLE_HEAD_RE =
  /^(?:#{1,6}\s+)?(第[一二三四五六七八九十百千零〇两0-9]+条(?:之[一二三四五六七八九十百千零〇两0-9]+)?)\s*(.*)$/u;

const MARKDOWN_HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/u;

const ARTICLE_LIMIT = 3500;
const FALLBACK_LIMIT = 3000;

type RawSegment = {
  articleNumber: string | null;
  sectionTitle: string | null;
  sectionPath: string | null;
  content: string;
};

export { normalizeLegalText } from "@/lib/knowledge/normalize-legal-text";

export function extractFrontMatter(rawText: string): {
  frontMatter: LegalDocumentFrontMatter | null;
  hasFrontMatter: boolean;
  body: string;
} {
  const normalized = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---")) {
    return { frontMatter: null, hasFrontMatter: false, body: normalized };
  }

  const endIndex = normalized.indexOf("\n---", 3);
  if (endIndex === -1) {
    return { frontMatter: null, hasFrontMatter: false, body: normalized };
  }

  const block = normalized.slice(4, endIndex).trim();
  const rest = normalized.slice(endIndex + 4).replace(/^\n/, "");
  const extras: Record<string, string> = {};
  const frontMatter: LegalDocumentFrontMatter = { extras };

  for (const line of block.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const colon = trimmed.indexOf(":");
    if (colon <= 0) {
      continue;
    }
    const key = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim();
    if (!key) {
      continue;
    }
    switch (key) {
      case "title":
        frontMatter.title = value;
        break;
      case "document_type":
        frontMatter.document_type = value;
        break;
      case "issuing_authority":
        frontMatter.issuing_authority = value;
        break;
      case "validity_status":
        frontMatter.validity_status = value;
        break;
      case "publish_date":
        frontMatter.publish_date = value;
        break;
      case "effective_date":
        frontMatter.effective_date = value;
        break;
      case "source_url":
        frontMatter.source_url = value;
        break;
      default:
        extras[key] = value;
        break;
    }
  }

  return { frontMatter, hasFrontMatter: true, body: rest };
}

function isArticleHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) {
    return false;
  }
  return ARTICLE_HEAD_RE.test(trimmed);
}

function parseArticleHead(line: string): {
  articleNumber: string;
  rest: string;
} | null {
  const match = line.trim().match(ARTICLE_HEAD_RE);
  if (!match) {
    return null;
  }
  return {
    articleNumber: match[1] ?? "",
    rest: (match[2] ?? "").trim(),
  };
}

function parseMarkdownHeading(
  line: string,
): { level: number; title: string } | null {
  const match = line.match(MARKDOWN_HEADING_RE);
  if (!match) {
    return null;
  }
  return {
    level: (match[1] ?? "#").length,
    title: (match[2] ?? "").trim(),
  };
}

function buildSectionPath(
  stack: { level: number; title: string }[],
): { sectionTitle: string | null; sectionPath: string | null } {
  if (stack.length === 0) {
    return { sectionTitle: null, sectionPath: null };
  }
  const sectionTitle = stack[stack.length - 1]?.title ?? null;
  const sectionPath = stack.map((item) => item.title).join(" / ");
  return { sectionTitle, sectionPath };
}

function splitOversizedContent(
  content: string,
  limit: number,
): string[] {
  if (content.length <= limit) {
    return [content];
  }

  const paragraphs = content.split(/\n{2,}/);
  const parts: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    const candidate = current
      ? `${current}\n\n${paragraph}`
      : paragraph;
    if (candidate.length <= limit) {
      current = candidate;
      continue;
    }
    if (current) {
      parts.push(current);
      current = "";
    }
    if (paragraph.length <= limit) {
      current = paragraph;
      continue;
    }
    // 极端长段：按句子边界拆分，尽量不从句中截断
    const sentences = paragraph.split(/(?<=[。！？；])/u);
    let sentenceBuf = "";
    for (const sentence of sentences) {
      const next = sentenceBuf + sentence;
      if (next.length <= limit) {
        sentenceBuf = next;
      } else {
        if (sentenceBuf) {
          parts.push(sentenceBuf);
        }
        if (sentence.length <= limit) {
          sentenceBuf = sentence;
        } else {
          // 无法在句界内控制时允许略超，保留整句
          parts.push(sentence);
          sentenceBuf = "";
        }
      }
    }
    if (sentenceBuf) {
      current = sentenceBuf;
    }
  }

  if (current) {
    parts.push(current);
  }

  return parts.length > 0 ? parts : [content];
}

function flushSegment(
  segments: RawSegment[],
  buffer: string[],
  articleNumber: string | null,
  sectionTitle: string | null,
  sectionPath: string | null,
): void {
  const content = buffer.join("\n").trim();
  if (!content) {
    return;
  }
  segments.push({
    articleNumber,
    sectionTitle,
    sectionPath,
    content,
  });
}

export function splitLegalDocument(normalizedBody: string): {
  segments: RawSegment[];
  sectionCount: number;
  articleCount: number;
  usedArticleSplit: boolean;
} {
  const lines = normalizedBody.split("\n");
  const headingStack: { level: number; title: string }[] = [];
  const segments: RawSegment[] = [];
  let buffer: string[] = [];
  let currentArticle: string | null = null;
  let sectionSnapshot = buildSectionPath(headingStack);
  let articleCount = 0;
  const seenSections = new Set<string>();

  for (const line of lines) {
    const heading = parseMarkdownHeading(line);
    if (heading && isArticleHeadingLine(line)) {
      flushSegment(
        segments,
        buffer,
        currentArticle,
        sectionSnapshot.sectionTitle,
        sectionSnapshot.sectionPath,
      );
      buffer = [];
      const article = parseArticleHead(line);
      currentArticle = article?.articleNumber ?? null;
      if (currentArticle) {
        articleCount += 1;
      }
      sectionSnapshot = buildSectionPath(headingStack);
      buffer.push(line.replace(/^#{1,6}\s+/, "").trim());
      continue;
    }

    if (heading) {
      flushSegment(
        segments,
        buffer,
        currentArticle,
        sectionSnapshot.sectionTitle,
        sectionSnapshot.sectionPath,
      );
      buffer = [];
      currentArticle = null;
      while (
        headingStack.length > 0 &&
        (headingStack[headingStack.length - 1]?.level ?? 0) >= heading.level
      ) {
        headingStack.pop();
      }
      headingStack.push(heading);
      seenSections.add(heading.title);
      sectionSnapshot = buildSectionPath(headingStack);
      buffer.push(line);
      continue;
    }

    if (isArticleHeadingLine(line) && !line.trimStart().startsWith("#")) {
      flushSegment(
        segments,
        buffer,
        currentArticle,
        sectionSnapshot.sectionTitle,
        sectionSnapshot.sectionPath,
      );
      buffer = [];
      const article = parseArticleHead(line);
      currentArticle = article?.articleNumber ?? null;
      if (currentArticle) {
        articleCount += 1;
      }
      sectionSnapshot = buildSectionPath(headingStack);
      buffer.push(line.trim());
      continue;
    }

    buffer.push(line);
  }

  flushSegment(
    segments,
    buffer,
    currentArticle,
    sectionSnapshot.sectionTitle,
    sectionSnapshot.sectionPath,
  );

  if (articleCount > 0) {
    return {
      segments,
      sectionCount: seenSections.size,
      articleCount,
      usedArticleSplit: true,
    };
  }

  // 降级：按二级/三级标题或自然段组合
  return {
    segments: fallbackSplit(normalizedBody, seenSections.size),
    sectionCount: seenSections.size,
    articleCount: 0,
    usedArticleSplit: false,
  };
}

function fallbackSplit(
  body: string,
  knownSectionCount: number,
): RawSegment[] {
  const lines = body.split("\n");
  const segments: RawSegment[] = [];
  const headingStack: { level: number; title: string }[] = [];
  let buffer: string[] = [];
  let sectionSnapshot = buildSectionPath(headingStack);
  let hasSubHeadings = false;

  for (const line of lines) {
    const heading = parseMarkdownHeading(line);
    if (heading && heading.level >= 2 && heading.level <= 3) {
      hasSubHeadings = true;
      flushSegment(
        segments,
        buffer,
        null,
        sectionSnapshot.sectionTitle,
        sectionSnapshot.sectionPath,
      );
      buffer = [];
      while (
        headingStack.length > 0 &&
        (headingStack[headingStack.length - 1]?.level ?? 0) >= heading.level
      ) {
        headingStack.pop();
      }
      headingStack.push(heading);
      sectionSnapshot = buildSectionPath(headingStack);
      buffer.push(line);
      continue;
    }
    buffer.push(line);
  }
  flushSegment(
    segments,
    buffer,
    null,
    sectionSnapshot.sectionTitle,
    sectionSnapshot.sectionPath,
  );

  if (hasSubHeadings && segments.length > 0) {
    return expandSegmentsByLimit(segments, FALLBACK_LIMIT);
  }

  // 按自然段组合
  const paragraphs = body
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter(Boolean);
  const combined: RawSegment[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph;
    if (next.length <= FALLBACK_LIMIT) {
      current = next;
    } else {
      if (current) {
        combined.push({
          articleNumber: null,
          sectionTitle: null,
          sectionPath: null,
          content: current,
        });
      }
      if (paragraph.length <= FALLBACK_LIMIT) {
        current = paragraph;
      } else {
        for (const part of splitOversizedContent(paragraph, FALLBACK_LIMIT)) {
          combined.push({
            articleNumber: null,
            sectionTitle: null,
            sectionPath: null,
            content: part,
          });
        }
        current = "";
      }
    }
  }
  if (current) {
    combined.push({
      articleNumber: null,
      sectionTitle: null,
      sectionPath: null,
      content: current,
    });
  }

  void knownSectionCount;
  return combined.length > 0
    ? combined
    : [
        {
          articleNumber: null,
          sectionTitle: null,
          sectionPath: null,
          content: body.trim(),
        },
      ];
}

function expandSegmentsByLimit(
  segments: RawSegment[],
  limit: number,
): RawSegment[] {
  const result: RawSegment[] = [];
  for (const segment of segments) {
    for (const part of splitOversizedContent(segment.content, limit)) {
      result.push({ ...segment, content: part });
    }
  }
  return result;
}

function detectTextWarnings(normalizedBody: string): ChunkingWarning[] {
  const warnings: ChunkingWarning[] = [];
  if (/\n{4,}\s*$/.test(normalizedBody) || /\n{3,}\s*$/.test(normalizedBody)) {
    warnings.push({
      code: "TRAILING_EMPTY_LINES",
      message: "文件末尾存在大量空行",
    });
  }
  if (
    /脚注|参考文献|参考文献目录|\^\[\d+\]|【注】/u.test(normalizedBody)
  ) {
    warnings.push({
      code: "POSSIBLE_FOOTNOTES",
      message: "可能包含脚注或参考文献",
    });
  }
  if (
    /第\s*\d+\s*页|—\s*\d+\s*—|-\s*\d+\s*-/u.test(normalizedBody)
  ) {
    warnings.push({
      code: "POSSIBLE_HEADERS_FOOTERS",
      message: "可能包含页眉页脚",
    });
  }
  return warnings;
}

export async function parseLegalMarkdown(
  input: ParseLegalMarkdownInput,
): Promise<ChunkingResult> {
  const warnings: ChunkingWarning[] = [];
  const errors: ChunkingError[] = [];
  const originalCharCount = input.rawText.length;

  const extracted = extractFrontMatter(input.rawText);
  const normalizedBody = normalizeLegalText(extracted.body);
  const normalizedCharCount = normalizedBody.length;

  if (!input.rawText.trim()) {
    errors.push({
      code: "EMPTY_FILE",
      message: "文件为空",
    });
  } else if (!normalizedBody.trim()) {
    errors.push({
      code: "EMPTY_CONTENT",
      message: "规范化后正文为空",
    });
  }

  if (!extracted.hasFrontMatter) {
    warnings.push({
      code: "MISSING_FRONT_MATTER",
      message: "缺少Front Matter",
    });
  } else if (!extracted.frontMatter?.title?.trim()) {
    warnings.push({
      code: "MISSING_TITLE",
      message: "Front Matter缺少title",
    });
  }

  const fmTitle = extracted.frontMatter?.title?.trim() ?? "";
  const dbTitle = input.targetDocumentTitle?.trim() ?? "";
  if (fmTitle && dbTitle && fmTitle !== dbTitle) {
    warnings.push({
      code: "TITLE_MISMATCH",
      message: "文件标题与目标文档名称不一致，请人工确认。",
    });
  }

  warnings.push(...detectTextWarnings(normalizedBody));

  const split = splitLegalDocument(normalizedBody);
  if (!split.usedArticleSplit && normalizedBody.trim()) {
    warnings.push({
      code: "NO_ARTICLE_NUMBERS",
      message: "未识别到标准法条编号，已按章节或自然段切分",
    });
  }

  const expanded: RawSegment[] = [];
  for (const segment of split.segments) {
    const limit = split.usedArticleSplit ? ARTICLE_LIMIT : FALLBACK_LIMIT;
    const parts = splitOversizedContent(segment.content, limit);
    if (parts.length > 1) {
      warnings.push({
        code: "LONG_ARTICLE",
        message: `存在超长条文${segment.articleNumber ? `（${segment.articleNumber}）` : ""}，已按自然段拆分`,
      });
    }
    parts.forEach((part, index) => {
      expanded.push({
        ...segment,
        content: part,
        // paragraph marker applied later
        articleNumber: segment.articleNumber,
        sectionTitle: segment.sectionTitle,
        sectionPath: segment.sectionPath,
      });
      void index;
    });
  }

  // 为同条多部分标记 paragraphNumber
  const articlePartCounter = new Map<string, number>();
  const draftsWithoutHash: Omit<DocumentChunkDraft, "contentHash">[] = [];

  expanded.forEach((segment, index) => {
    const sameArticleParts = expanded.filter(
      (item) =>
        item.articleNumber &&
        item.articleNumber === segment.articleNumber,
    );
    let paragraphNumber: string | null = null;
    if (segment.articleNumber && sameArticleParts.length > 1) {
      const key = segment.articleNumber;
      const next = (articlePartCounter.get(key) ?? 0) + 1;
      articlePartCounter.set(key, next);
      paragraphNumber = `第${next}部分`;
    }

    draftsWithoutHash.push({
      chunkIndex: index + 1,
      sectionTitle: segment.sectionTitle,
      sectionPath: segment.sectionPath,
      articleNumber: segment.articleNumber,
      paragraphNumber,
      content: segment.content,
      sourcePageStart: null,
      sourcePageEnd: null,
      tokenCount: null,
      metadata: {},
      warningMessages: [],
    });
  });

  const chunks: DocumentChunkDraft[] = [];
  try {
    for (const draft of draftsWithoutHash) {
      const contentHash = await sha256Hex(draft.content);
      chunks.push({ ...draft, contentHash });
    }
  } catch {
    errors.push({
      code: "HASH_FAILED",
      message: "哈希计算失败",
    });
  }

  // 重复检查
  const hashFirstIndex = new Map<string, number>();
  const articleFirstIndex = new Map<string, number>();
  let duplicateCount = 0;

  for (const chunk of chunks) {
    const hashPrev = hashFirstIndex.get(chunk.contentHash);
    if (hashPrev !== undefined) {
      duplicateCount += 1;
      const message = `可能与第${hashPrev}个切片重复`;
      chunk.warningMessages.push(message);
      warnings.push({
        code: "DUPLICATE_CONTENT",
        message: `出现重复正文：切片${chunk.chunkIndex}${message}`,
        chunkIndex: chunk.chunkIndex,
      });
    } else {
      hashFirstIndex.set(chunk.contentHash, chunk.chunkIndex);
    }

    if (chunk.articleNumber) {
      const articlePrev = articleFirstIndex.get(chunk.articleNumber);
      // 同条多部分不算重复条文编号
      if (
        articlePrev !== undefined &&
        !chunk.paragraphNumber
      ) {
        warnings.push({
          code: "DUPLICATE_ARTICLE",
          message: `出现重复条文编号：${chunk.articleNumber}`,
          chunkIndex: chunk.chunkIndex,
        });
        chunk.warningMessages.push(
          `可能与第${articlePrev}个切片条文编号重复`,
        );
      } else if (articlePrev === undefined) {
        articleFirstIndex.set(chunk.articleNumber, chunk.chunkIndex);
      }
    }

    if (chunk.chunkIndex !== chunks.indexOf(chunk) + 1) {
      errors.push({
        code: "INVALID_CHUNK_INDEX",
        message: "切片编号异常",
        chunkIndex: chunk.chunkIndex,
      });
    }
  }

  // 校验连续编号
  for (let i = 0; i < chunks.length; i += 1) {
    if (chunks[i]?.chunkIndex !== i + 1) {
      errors.push({
        code: "INVALID_CHUNK_INDEX",
        message: "切片编号异常",
      });
      break;
    }
  }

  void duplicateCount;
  void input.fileName;

  const base = {
    frontMatter: extracted.frontMatter,
    hasFrontMatter: extracted.hasFrontMatter,
    bodyText: normalizedBody,
    originalCharCount,
    normalizedCharCount,
    sectionCount: split.sectionCount,
    articleCount: split.articleCount,
    chunks,
    warnings,
    errors,
  };

  if (errors.length > 0) {
    return { ok: false, ...base };
  }

  return { ok: true, ...base };
}
