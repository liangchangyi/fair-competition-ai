import type { Metadata } from "next";
import { Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import { getRequestAuth } from "@/lib/auth/request-auth";
import "./globals.css";

const notoSans = Noto_Sans_SC({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const notoSerif = Noto_Serif_SC({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "公平竞争审查AI",
  description:
    "基于现行规范、官方案例和专业规则库的政策措施初步审查工具",
};

async function getLayoutAuthState(): Promise<{
  userEmail: string | null;
  authSessionUnavailable: boolean;
}> {
  try {
    const auth = await getRequestAuth();
    const email = auth.user?.email;
    return {
      userEmail: typeof email === "string" && email.length > 0 ? email : null,
      authSessionUnavailable: auth.authSessionUnavailable,
    };
  } catch {
    return { userEmail: null, authSessionUnavailable: false };
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { userEmail, authSessionUnavailable } = await getLayoutAuthState();

  return (
    <html
      lang="zh-CN"
      className={`${notoSans.variable} ${notoSerif.variable} h-full antialiased`}
    >
      <body className="flex min-h-dvh flex-col font-sans">
        <AppShell
          userEmail={userEmail}
          authSessionUnavailable={authSessionUnavailable}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
