type MissingFactsListProps = {
  facts: readonly string[];
};

export function MissingFactsList({ facts }: MissingFactsListProps) {
  return (
    <ol className="space-y-3">
      {facts.map((fact, index) => (
        <li
          key={fact}
          className="flex gap-3 rounded-sm border border-border bg-background px-3 py-3 text-sm leading-7 text-foreground"
        >
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-accent text-xs text-white">
            {index + 1}
          </span>
          <span>{fact}</span>
        </li>
      ))}
    </ol>
  );
}
