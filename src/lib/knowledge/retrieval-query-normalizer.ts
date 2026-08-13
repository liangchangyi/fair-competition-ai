export type RetrievalHitPath =
  | "core_legal"
  | "original_question"
  | "local_supplement";

export type LegalRetrievalQueries = {
  originalQuestion: string;
  coreLegalQuery: string;
  supplementalLocalQuery: string | null;
  jurisdictionSpecificRequest: boolean;
  detectedRegion: string | null;
};

export type LegalRetrievalQueryInput = {
  originalQuestion: string;
};

const JURISDICTION_SPECIFIC_PATTERNS: RegExp[] = [
  /有哪些(?:具体)?(?:规定|规则|文件|办法|细则)/,
  /(?:省|市|区|县|自治区).{0,12}(?:实施(?:办法|细则|规定)|具体规定|审查程序)/,
  /实施办法(?:是什么|有哪些|如何|怎样)/,
  /当地(?:是否|有|存在).{0,12}(?:特殊|专门).{0,12}(?:程序|规定|要求|规则)/,
  /(?:具体政策|具体文件|某份.{0,8}政策).{0,12}(?:是否合法|是否符合|能否通过)/,
  /配套(?:程序|文件|规定|细则|办法)/,
  /地方性(?:规定|规则|文件|规范|标准)/,
  /地方专项(?:规则|规定|文件)/,
  /审查程序(?:有哪些|是什么|包括哪些)/,
];

const ADMIN_SUBJECT_REPLACEMENTS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /某[省市区县乡]/g, replacement: "地方政府" },
  {
    pattern: /[\u4e00-\u9fff]{2,12}?(?:省|自治区|特别行政区)(?=.{0,6}(?:拟|将|对|向|人大|政府|行政|发布|制定|出台))/g,
    replacement: "地方政府",
  },
  {
    pattern: /[\u4e00-\u9fff]{2,12}?市(?=.{0,6}(?:拟|将|对|向|人大|政府|行政|发布|制定|出台))/g,
    replacement: "地方政府",
  },
  {
    pattern: /[\u4e00-\u9fff]{2,12}?[市区县](?=人民政府|政府|行政机关)/g,
    replacement: "地方政府",
  },
];

const RISK_TAIL_PATTERNS = [
  /[，,]?该措施可能涉及哪些[^？?]*[？?]?$/,
  /[，,]?可能涉及哪些[^？?]*[？?]?$/,
  /[，,]?是否存在[^？?]*[？?]?$/,
  /[，,]?是否(?:合法|违法|合规)[^？?]*[？?]?$/,
];

function stripRiskTail(text: string): string {
  let result = text.trim();
  for (const pattern of RISK_TAIL_PATTERNS) {
    result = result.replace(pattern, "").trim();
  }
  return result.replace(/[？?]+$/, "").trim();
}

function appendCoreLegalFraming(text: string): string {
  const normalized = stripRiskTail(text);

  if (/财政奖励|专项奖励|补贴|资助|优惠|扶持资金|奖补/.test(normalized)) {
    return `${normalized}，是否涉及特定经营者选择性、差异化财政奖励、地域性差别待遇或者限制公平竞争？`;
  }

  if (/本地|地域|注册|纳税|属地|差别待遇|准入/.test(normalized)) {
    return `${normalized}，是否涉及地域性差别待遇、限制外地经营者或者限制公平竞争？`;
  }

  if (/风险|审查|公平竞争/.test(normalized)) {
    return `${normalized}，是否涉及限制或者排除竞争、差别待遇或者不公平竞争风险？`;
  }

  return normalized;
}

export function extractPrimaryRegion(question: string): string | null {
  const cityMatch = question.match(/([\u4e00-\u9fff]{2,10})市/);
  if (cityMatch) {
    return `${cityMatch[1]}市`;
  }

  const provinceMatch = question.match(/([\u4e00-\u9fff]{2,10}(?:省|自治区|特别行政区))/);
  if (provinceMatch) {
    return provinceMatch[1];
  }

  const districtMatch = question.match(/([\u4e00-\u9fff]{2,10}[市区县])/);
  if (districtMatch && /[市区县]/.test(districtMatch[1])) {
    return districtMatch[1];
  }

  return null;
}

export function detectJurisdictionSpecificRequest(question: string): boolean {
  const trimmed = question.trim();
  if (!trimmed) {
    return false;
  }

  return JURISDICTION_SPECIFIC_PATTERNS.some((pattern) => pattern.test(trimmed));
}

const CORE_QUERY_MIN_LENGTH = 2;
const CORE_QUERY_MAX_LENGTH = 1_000;

function isUnsafeQueryText(value: string): boolean {
  const lowered = value.toLowerCase();
  return (
    lowered.includes("[object object]") ||
    lowered.includes("undefined") ||
    lowered.includes("null") ||
    value.includes("{") ||
    value.includes("}")
  );
}

export function sanitizeCoreLegalQuery(
  originalQuestion: string,
  coreLegalQuery: string,
): string {
  const original = originalQuestion.trim();
  const trimmed = coreLegalQuery.trim();

  if (
    !trimmed ||
    trimmed.length < CORE_QUERY_MIN_LENGTH ||
    trimmed.length > CORE_QUERY_MAX_LENGTH ||
    isUnsafeQueryText(trimmed)
  ) {
    return original;
  }

  return trimmed;
}

export function buildCoreLegalQuery(originalQuestion: string): string {
  try {
    let normalized = originalQuestion.trim();

    for (const { pattern, replacement } of ADMIN_SUBJECT_REPLACEMENTS) {
      normalized = normalized.replace(pattern, replacement);
    }

    normalized = normalized.replace(/\s+/g, "");
    const framed = appendCoreLegalFraming(normalized);
    return sanitizeCoreLegalQuery(originalQuestion, framed);
  } catch {
    return originalQuestion.trim();
  }
}

function buildSupplementalLocalQuery(
  originalQuestion: string,
  region: string | null,
  jurisdictionSpecificRequest: boolean,
): string | null {
  if (jurisdictionSpecificRequest) {
    const trimmed = originalQuestion.trim();
    return trimmed.length >= CORE_QUERY_MIN_LENGTH &&
      trimmed.length <= CORE_QUERY_MAX_LENGTH
      ? trimmed
      : null;
  }

  if (!region) {
    return null;
  }

  const query = `${region} 公平竞争审查 地方性规定 实施办法`.trim();
  return query.length >= CORE_QUERY_MIN_LENGTH &&
    query.length <= CORE_QUERY_MAX_LENGTH
    ? query
    : null;
}

export function buildLegalRetrievalQueries(
  input: LegalRetrievalQueryInput,
): LegalRetrievalQueries {
  const originalQuestion = input.originalQuestion.trim();
  const jurisdictionSpecificRequest =
    detectJurisdictionSpecificRequest(originalQuestion);
  const detectedRegion = extractPrimaryRegion(originalQuestion);
  const coreLegalQuery = buildCoreLegalQuery(originalQuestion);
  const supplementalLocalQuery = buildSupplementalLocalQuery(
    originalQuestion,
    detectedRegion,
    jurisdictionSpecificRequest,
  );

  return {
    originalQuestion,
    coreLegalQuery,
    supplementalLocalQuery,
    jurisdictionSpecificRequest,
    detectedRegion,
  };
}
