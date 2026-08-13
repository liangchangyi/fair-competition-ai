export type PageErrorRouteGroup =
  | "global"
  | "root"
  | "login"
  | "review"
  | "history"
  | "knowledge";

/**
 * 页面错误边界最小安全日志：禁止输出内部异常详情或业务标识。
 */
export function logPageErrorBoundary(input: {
  routeGroup: PageErrorRouteGroup;
  hasDigest: boolean;
}): void {
  console.warn(
    [
      "operation=page-error-boundary",
      `routeGroup=${input.routeGroup}`,
      "status=rendered",
      `hasDigest=${input.hasDigest ? "true" : "false"}`,
    ].join(" "),
  );
}
