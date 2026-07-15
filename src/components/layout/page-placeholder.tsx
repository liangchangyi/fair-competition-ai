type PagePlaceholderProps = {
  title: string;
  description: string;
};

export function PagePlaceholder({ title, description }: PagePlaceholderProps) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-6 py-10 sm:px-10 sm:py-12">
      <header className="border-b border-border pb-6">
        <h1 className="font-serif text-2xl font-semibold tracking-wide text-accent sm:text-3xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted sm:text-base sm:leading-8">
          {description}
        </p>
      </header>

      <section className="mt-8 rounded-sm border border-border bg-surface px-5 py-6">
        <p className="text-sm leading-7 text-foreground">
          当前页面为静态占位，业务功能尚未接入。
        </p>
        <p className="mt-2 text-sm leading-7 text-muted">
          本系统仅提供研究辅助与初步风险识别，输出不构成具有法定效力的正式公平竞争审查结论。
        </p>
      </section>
    </main>
  );
}
