"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";

type AppShellProps = {
  children: ReactNode;
  userEmail: string | null;
  authSessionUnavailable?: boolean;
};

function isAuthChromePath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    /^\/review\/[^/]+\/print\/?$/.test(pathname)
  );
}

export function AppShell({
  children,
  userEmail,
  authSessionUnavailable = false,
}: AppShellProps) {
  const pathname = usePathname();
  const hideNav = isAuthChromePath(pathname);

  if (hideNav) {
    return (
      <div className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background text-foreground md:flex-row">
      <Sidebar
        userEmail={userEmail}
        authSessionUnavailable={authSessionUnavailable}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
