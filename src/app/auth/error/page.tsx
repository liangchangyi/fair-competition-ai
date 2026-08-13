import Link from "next/link";

export default function AuthErrorPage() {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-sm border border-border bg-surface px-6 py-8 text-center shadow-sm">
        <h1 className="font-serif text-2xl font-semibold tracking-wide text-accent">
          认证未完成
        </h1>
        <p className="mt-3 text-sm leading-7 text-muted">
          邮箱确认链接无效或已过期。请重新登录，或再次注册后查收确认邮件。
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex h-11 items-center justify-center rounded-sm bg-accent px-5 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          返回登录页
        </Link>
      </div>
    </main>
  );
}
