/** 政策文件只读查询固定名称（禁止传入 fileId 等动态标识符）。 */
export const POLICY_FILE_QUERY_NAMES = {
  LIST: "policy-file-list",
  DOWNLOAD_METADATA: "policy-file-download-metadata",
  EXTRACT_METADATA: "policy-file-extract-metadata",
  DELETE_METADATA: "policy-file-delete-metadata",
  REVIEW_LINK_METADATA: "policy-file-review-link-metadata",
} as const;

export type PolicyFileQueryName =
  (typeof POLICY_FILE_QUERY_NAMES)[keyof typeof POLICY_FILE_QUERY_NAMES];

export const POLICY_FILE_LIST_UNAVAILABLE_MESSAGE =
  "文件列表服务暂时不可用，请稍后重试。";

export const POLICY_FILE_DATA_UNAVAILABLE_MESSAGE =
  "文件数据服务暂时不可用，请稍后重试。";
