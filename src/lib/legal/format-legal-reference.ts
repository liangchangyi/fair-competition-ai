/**
 * 法律引用位置字段的统一展示格式化。
 * 不修改数据库原始值，仅用于界面与导出展示。
 */

function asTrimmedText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * 规范化条文编号展示。
 * - 第四条 → 第四条
 * - 第4条 → 第4条
 * - 4 → 第4条
 * - 四 → 第四条
 * - 空值 → null（调用方决定是否显示）
 */
export function formatArticleNumber(
  articleNumber: string | null | undefined,
): string | null {
  const value = asTrimmedText(articleNumber);
  if (!value) {
    return null;
  }

  if (/^第.+条$/.test(value)) {
    return value;
  }

  if (/^\d+$/.test(value)) {
    return `第${value}条`;
  }

  if (/^[零一二三四五六七八九十百千两]+$/.test(value)) {
    return `第${value}条`;
  }

  return value;
}

/**
 * 规范化段落/款编号展示。
 * - 第一款 → 第一款
 * - 第1款 → 第1款
 * - 1 → 第1款
 * - 第1部分 → 第1部分（已带完整单位则保留）
 */
export function formatParagraphNumber(
  paragraphNumber: string | null | undefined,
): string | null {
  const value = asTrimmedText(paragraphNumber);
  if (!value) {
    return null;
  }

  if (/^第.+[条款项部分]$/.test(value)) {
    return value;
  }

  if (/^\d+$/.test(value)) {
    return `第${value}款`;
  }

  if (/^[零一二三四五六七八九十百千两]+$/.test(value)) {
    return `第${value}款`;
  }

  return value;
}

export type LegalLocationInput = {
  documentTitle?: string | null;
  sectionPath?: string | null;
  sectionTitle?: string | null;
  articleNumber?: string | null;
  paragraphNumber?: string | null;
};

function stripLeadingDocumentTitle(
  sectionPath: string,
  documentTitle: string,
): string {
  if (sectionPath === documentTitle) {
    return "";
  }
  const prefix = `${documentTitle} / `;
  if (sectionPath.startsWith(prefix)) {
    return sectionPath.slice(prefix.length).trim();
  }
  return sectionPath;
}

/**
 * 统一拼接法律引用位置：
 * 文档名称 / 章节路径 · 条文编号 · 段落编号
 * 自动过滤空字段，避免重复“第”“条”“款”和多余分隔符。
 */
export function formatLegalLocation(input: LegalLocationInput): string {
  const documentTitle = asTrimmedText(input.documentTitle);
  const rawSectionPath = asTrimmedText(input.sectionPath);
  const sectionTitle = asTrimmedText(input.sectionTitle);

  const pathParts: string[] = [];
  if (documentTitle) {
    pathParts.push(documentTitle);
  }

  let sectionPath = rawSectionPath;
  if (sectionPath && documentTitle) {
    sectionPath = asTrimmedText(
      stripLeadingDocumentTitle(sectionPath, documentTitle),
    );
  }

  if (sectionPath) {
    pathParts.push(sectionPath);
    if (
      sectionTitle &&
      sectionPath !== sectionTitle &&
      !sectionPath.endsWith(` / ${sectionTitle}`) &&
      !sectionPath.split(" / ").includes(sectionTitle)
    ) {
      pathParts.push(sectionTitle);
    }
  } else if (sectionTitle) {
    pathParts.push(sectionTitle);
  }

  const refParts: string[] = [];
  const article = formatArticleNumber(input.articleNumber);
  const paragraph = formatParagraphNumber(input.paragraphNumber);
  if (article) {
    refParts.push(article);
  }
  if (paragraph) {
    refParts.push(paragraph);
  }

  const left = pathParts.filter(Boolean).join(" / ");
  const right = refParts.join(" · ");

  if (left && right) {
    return `${left} · ${right}`;
  }
  return left || right;
}
