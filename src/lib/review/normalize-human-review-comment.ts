/** 人工复核意见最大长度，与 {@link HUMAN_REVIEW_NOTE_MAX_LENGTH} 保持一致。 */
export const HUMAN_REVIEW_COMMENT_MAX_LENGTH = 2_000;

const EMPTY_LITERALS = new Set(["undefined", "null"]);

/**
 * 将人工复核意见规范为安全字符串：非字符串、null、undefined 及字面量 "undefined"/"null" 均视为空。
 * 保留正常意见的内部换行与内部空格，仅删除首尾空白。
 */
export function normalizeHumanReviewComment(value: unknown): string {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return "";
  }
  if (EMPTY_LITERALS.has(trimmed.toLowerCase())) {
    return "";
  }
  return trimmed;
}

/** 网页 / Word / PDF 统一空意见展示文案。 */
export function formatHumanReviewCommentForDisplay(value: unknown): string {
  const normalized = normalizeHumanReviewComment(value);
  return normalized.length > 0 ? normalized : "未填写";
}
