export const MIN_POLICY_INPUT_LENGTH = 50;
export const MAX_POLICY_INPUT_LENGTH = 30_000;

/** 接近上限时前端提示阈值（90%） */
export const POLICY_INPUT_NEAR_LIMIT_THRESHOLD = 27_000;

export const POLICY_INPUT_ERROR_MESSAGES = {
  REVIEW_INPUT_EMPTY: "请输入或上传需要审查的政策文本。",
  REVIEW_INPUT_TOO_SHORT: "政策文本内容过短，无法形成可靠审查。",
  REVIEW_INPUT_TOO_LONG: "政策文本超过当前支持的最大长度，请拆分后审查。",
  REVIEW_INPUT_INVALID_CONTROL_CHARACTER:
    "政策文本包含无效控制字符，请重新粘贴或上传。",
  REVIEW_INPUT_BINARY_CONTENT: "检测到非文本内容，请确认文件格式后重试。",
  REVIEW_INPUT_INSUFFICIENT_CONTENT:
    "政策文本缺少实质性内容，无法形成可靠审查。",
} as const;

export type PolicyInputValidationErrorCode =
  keyof typeof POLICY_INPUT_ERROR_MESSAGES;

export type PolicyInputValidationResult =
  | {
      valid: true;
      text: string;
      characterCount: number;
    }
  | {
      valid: false;
      code: PolicyInputValidationErrorCode;
      message: string;
    };

const DISALLOWED_CONTROL_CHAR_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const CLAUSE_HEADING_PATTERN =
  /第[\d一二三四五六七八九十百千万零〇两]+条/g;

const ORDERED_ITEM_PATTERN =
  /^[\s]*[（(][一二三四五六七八九十\d]+[）)]/gm;

const BULLET_ITEM_PATTERN = /^[\s]*[一二三四五六七八九十]+[、.．]/gm;

const PUNCTUATION_AND_SYMBOL_PATTERN = /[\s\p{P}\p{S}]/gu;

/** 实质性内容下限：低于此值且整体长度达标时，才判定为“仅编号无正文” */
const MIN_SUBSTANTIVE_CONTENT_LENGTH = 20;

/** 不可见控制字符占比超过此值时，判定为疑似二进制 */
const BINARY_CONTROL_RATIO_THRESHOLD = 0.05;

/**
 * 统一规范化政策审查输入文本（纯函数，不修改语义内容）。
 */
export function normalizePolicyInput(raw: string): string {
  let text = raw.replace(/^\uFEFF/u, "");
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  text = text.replace(/[\u00A0\u3000]/g, " ");
  text = text.replace(/[ \t]+$/gm, "");
  text = text.replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

function countDisallowedControlCharacters(text: string): number {
  const matches = text.match(DISALLOWED_CONTROL_CHAR_PATTERN);
  return matches?.length ?? 0;
}

function countEffectiveCharacters(text: string): number {
  return text.replace(/\s/g, "").length;
}

function countSubstantiveCharacters(text: string): number {
  let remainder = text;
  remainder = remainder.replace(CLAUSE_HEADING_PATTERN, "");
  remainder = remainder.replace(ORDERED_ITEM_PATTERN, "");
  remainder = remainder.replace(BULLET_ITEM_PATTERN, "");
  return remainder.replace(PUNCTUATION_AND_SYMBOL_PATTERN, "").length;
}

function isInsufficientClauseOnlyContent(text: string): boolean {
  if (text.length < MIN_POLICY_INPUT_LENGTH) {
    return false;
  }

  const substantiveLength = countSubstantiveCharacters(text);
  if (substantiveLength >= MIN_SUBSTANTIVE_CONTENT_LENGTH) {
    return false;
  }

  const clauseMatches = text.match(CLAUSE_HEADING_PATTERN);
  if (!clauseMatches || clauseMatches.length < 2) {
    return false;
  }

  return substantiveLength < MIN_SUBSTANTIVE_CONTENT_LENGTH;
}

function isBinaryLikeContent(text: string): boolean {
  const disallowedCount = countDisallowedControlCharacters(text);
  if (disallowedCount === 0) {
    return false;
  }
  return disallowedCount / text.length > BINARY_CONTROL_RATIO_THRESHOLD;
}

/**
 * 统一校验政策审查输入文本（纯函数，服务器端最终权威）。
 */
export function validatePolicyInput(raw: string): PolicyInputValidationResult {
  if (raw.includes("\u0000")) {
    return {
      valid: false,
      code: "REVIEW_INPUT_INVALID_CONTROL_CHARACTER",
      message: POLICY_INPUT_ERROR_MESSAGES.REVIEW_INPUT_INVALID_CONTROL_CHARACTER,
    };
  }

  const text = normalizePolicyInput(raw);

  if (text.length === 0 || countEffectiveCharacters(text) === 0) {
    return {
      valid: false,
      code: "REVIEW_INPUT_EMPTY",
      message: POLICY_INPUT_ERROR_MESSAGES.REVIEW_INPUT_EMPTY,
    };
  }

  const disallowedCount = countDisallowedControlCharacters(text);
  if (disallowedCount > 0) {
    if (isBinaryLikeContent(text)) {
      return {
        valid: false,
        code: "REVIEW_INPUT_BINARY_CONTENT",
        message: POLICY_INPUT_ERROR_MESSAGES.REVIEW_INPUT_BINARY_CONTENT,
      };
    }
    return {
      valid: false,
      code: "REVIEW_INPUT_INVALID_CONTROL_CHARACTER",
      message: POLICY_INPUT_ERROR_MESSAGES.REVIEW_INPUT_INVALID_CONTROL_CHARACTER,
    };
  }

  if (text.length > MAX_POLICY_INPUT_LENGTH) {
    return {
      valid: false,
      code: "REVIEW_INPUT_TOO_LONG",
      message: POLICY_INPUT_ERROR_MESSAGES.REVIEW_INPUT_TOO_LONG,
    };
  }

  if (text.length < MIN_POLICY_INPUT_LENGTH) {
    return {
      valid: false,
      code: "REVIEW_INPUT_TOO_SHORT",
      message: POLICY_INPUT_ERROR_MESSAGES.REVIEW_INPUT_TOO_SHORT,
    };
  }

  if (isInsufficientClauseOnlyContent(text)) {
    return {
      valid: false,
      code: "REVIEW_INPUT_INSUFFICIENT_CONTENT",
      message: POLICY_INPUT_ERROR_MESSAGES.REVIEW_INPUT_INSUFFICIENT_CONTENT,
    };
  }

  return {
    valid: true,
    text,
    characterCount: text.length,
  };
}

export function getNormalizedPolicyInputCharacterCount(raw: string): number {
  return normalizePolicyInput(raw).length;
}
