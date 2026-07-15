import { SETTINGS_SECTIONS } from "@/data/settings-demo";
import type { SettingsSectionId } from "@/types/settings";

type SettingsNavProps = {
  active: SettingsSectionId;
  onChange: (id: SettingsSectionId) => void;
};

export function SettingsNav({ active, onChange }: SettingsNavProps) {
  return (
    <nav
      aria-label="设置分类"
      className="flex gap-2 overflow-x-auto border-b border-border pb-3 lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4"
    >
      {SETTINGS_SECTIONS.map((section) => {
        const selected = active === section.id;
        return (
          <button
            key={section.id}
            type="button"
            onClick={() => onChange(section.id)}
            className={[
              "whitespace-nowrap rounded-sm px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              selected
                ? "bg-accent text-white"
                : "border border-border bg-surface text-foreground hover:bg-[#e8eef5] lg:border-transparent",
            ].join(" ")}
          >
            {section.label}
          </button>
        );
      })}
    </nav>
  );
}
