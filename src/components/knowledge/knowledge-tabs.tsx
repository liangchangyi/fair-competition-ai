import type { KnowledgeTab } from "@/types/knowledge";

type KnowledgeTabsProps = {
  activeTab: KnowledgeTab;
  onChange: (tab: KnowledgeTab) => void;
};

const TABS: readonly { id: KnowledgeTab; label: string }[] = [
  { id: "regulations", label: "现行规范" },
  { id: "cases", label: "官方案例" },
  { id: "rules", label: "审查规则" },
] as const;

export function KnowledgeTabs({ activeTab, onChange }: KnowledgeTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="知识库分类"
      className="flex flex-wrap gap-2 border-b border-border pb-3"
    >
      {TABS.map((tab) => {
        const selected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={[
              "rounded-sm px-4 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              selected
                ? "bg-accent text-white"
                : "border border-border bg-surface text-foreground hover:bg-[#e8eef5]",
            ].join(" ")}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
