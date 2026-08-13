/** 地区规范探测只读查询固定名称（禁止使用动态地区名）。 */
export const REGION_RETRIEVAL_QUERY_NAMES = {
  DOCUMENT_PROBE: "knowledge-region-document-probe",
} as const;

export type RegionRetrievalQueryName =
  (typeof REGION_RETRIEVAL_QUERY_NAMES)[keyof typeof REGION_RETRIEVAL_QUERY_NAMES];

export const REGION_DOCUMENT_PROBE_UNAVAILABLE_MESSAGE =
  "地方规范检索服务暂时不可用，请稍后重试。";

export const REVIEW_REGION_RETRIEVAL_UNAVAILABLE_MESSAGE =
  "地方规范检索服务暂时不可用，本次审查未生成结果，请稍后重试。";
