export type NavItem = {
  href: string;
  label: string;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "首页" },
  { href: "/chat", label: "知识问答" },
  { href: "/review", label: "政策审查" },
  { href: "/knowledge", label: "知识库管理" },
  { href: "/history", label: "审查记录" },
  { href: "/settings", label: "系统设置" },
] as const;

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}
