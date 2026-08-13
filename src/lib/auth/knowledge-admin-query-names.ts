/** 知识库管理员检查只读查询固定名称。 */
export const KNOWLEDGE_ADMIN_QUERY_NAMES = {
  ADMIN_RPC: "knowledge-admin-check-rpc",
  USER_ROLES_FALLBACK: "knowledge-admin-user-roles-fallback",
} as const;

export type KnowledgeAdminQueryName =
  (typeof KNOWLEDGE_ADMIN_QUERY_NAMES)[keyof typeof KNOWLEDGE_ADMIN_QUERY_NAMES];

export const KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE =
  "管理员权限检查服务暂时不可用，请稍后重试。";

export const KNOWLEDGE_ADMIN_REQUIRED_MESSAGE =
  "你没有访问知识库管理功能的权限。";
