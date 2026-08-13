/**
 * 权限检查安全日志：仅记录资源类型与是否允许，不记录身份与资源标识。
 */
export function logAuthorizationCheck(input: {
  resource: "review" | "file";
  allowed: boolean;
}): void {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  console.debug(
    [
      "operation=authorization-check",
      `resource=${input.resource}`,
      `allowed=${input.allowed}`,
    ].join(" "),
  );
}
