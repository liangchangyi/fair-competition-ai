import { SOURCE_LABELS } from "@/data/settings-demo";
import type {
  RetrievalSettings,
  RetrievalSourceId,
} from "@/types/settings";
import { SettingsSection } from "./settings-section";

type RetrievalSettingsPanelProps = {
  value: RetrievalSettings;
  onChange: (next: RetrievalSettings) => void;
};

const fieldClassName =
  "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function RetrievalSettingsPanel({
  value,
  onChange,
}: RetrievalSettingsPanelProps) {
  function moveSource(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= value.sourcePriority.length) {
      return;
    }
    const next = [...value.sourcePriority];
    const current = next[index];
    const swap = next[target];
    if (!current || !swap) {
      return;
    }
    next[index] = swap;
    next[target] = current;
    onChange({ ...value, sourcePriority: next });
  }

  return (
    <SettingsSection
      title="知识检索配置"
      description="控制规范、案例与规则的检索范围和引用展示"
    >
      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          默认检索范围
        </legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Checkbox
            id="scope-regulations"
            label="现行规范"
            checked={value.scopes.regulations}
            onChange={(checked) =>
              onChange({
                ...value,
                scopes: { ...value.scopes, regulations: checked },
              })
            }
          />
          <Checkbox
            id="scope-cases"
            label="官方案例"
            checked={value.scopes.cases}
            onChange={(checked) =>
              onChange({
                ...value,
                scopes: { ...value.scopes, cases: checked },
              })
            }
          />
          <Checkbox
            id="scope-rules"
            label="人工审查规则"
            checked={value.scopes.rules}
            onChange={(checked) =>
              onChange({
                ...value,
                scopes: { ...value.scopes, rules: checked },
              })
            }
          />
          <Checkbox
            id="scope-academic"
            label="学术材料"
            checked={value.scopes.academic}
            onChange={(checked) =>
              onChange({
                ...value,
                scopes: { ...value.scopes, academic: checked },
              })
            }
          />
        </div>
      </fieldset>

      <div>
        <p className="text-xs font-medium text-foreground">来源优先级</p>
        <ol className="mt-3 space-y-2">
          {value.sourcePriority.map((sourceId, index) => (
            <li
              key={sourceId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-background px-3 py-2.5"
            >
              <span className="text-sm text-foreground">
                {index + 1}. {SOURCE_LABELS[sourceId as RetrievalSourceId]}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => moveSource(index, -1)}
                  disabled={index === 0}
                  className="rounded-sm border border-border px-2.5 py-1 text-xs text-accent disabled:cursor-not-allowed disabled:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  上移
                </button>
                <button
                  type="button"
                  onClick={() => moveSource(index, 1)}
                  disabled={index === value.sourcePriority.length - 1}
                  className="rounded-sm border border-border px-2.5 py-1 text-xs text-accent disabled:cursor-not-allowed disabled:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  下移
                </button>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          失效文件处理
        </legend>
        <div className="mt-3 space-y-2">
          {(
            [
              "默认排除失效文件",
              "仅在历史法律问题中检索",
              "允许全部检索",
            ] as const
          ).map((option) => (
            <label
              key={option}
              className="flex items-center gap-2 text-sm text-foreground"
            >
              <input
                type="radio"
                name="expired-file-policy"
                checked={value.expiredFilePolicy === option}
                onChange={() =>
                  onChange({ ...value, expiredFilePolicy: option })
                }
                className="accent-[var(--accent)]"
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="max-chunks"
            className="text-xs font-medium text-foreground"
          >
            每次最多检索切片
          </label>
          <input
            id="max-chunks"
            type="number"
            min={1}
            max={50}
            value={value.maxChunks}
            onChange={(event) =>
              onChange({
                ...value,
                maxChunks: Number(event.target.value) || 1,
              })
            }
            className={fieldClassName}
          />
        </div>
        <div>
          <label
            htmlFor="max-per-source"
            className="text-xs font-medium text-foreground"
          >
            每类来源最多返回
          </label>
          <input
            id="max-per-source"
            type="number"
            min={1}
            max={20}
            value={value.maxPerSource}
            onChange={(event) =>
              onChange({
                ...value,
                maxPerSource: Number(event.target.value) || 1,
              })
            }
            className={fieldClassName}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="min-relevance"
          className="text-xs font-medium text-foreground"
        >
          最低相关度：{value.minRelevance.toFixed(2)}
        </label>
        <input
          id="min-relevance"
          type="range"
          min={0.5}
          max={0.95}
          step={0.01}
          value={value.minRelevance}
          onChange={(event) =>
            onChange({
              ...value,
              minRelevance: Number(event.target.value),
            })
          }
          className="mt-3 w-full accent-[var(--accent)]"
        />
        <p className="mt-2 text-xs leading-6 text-muted">
          相关度阈值过低可能引入无关材料，过高可能遗漏同义表达。
        </p>
      </div>

      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          引用要求
        </legend>
        <div className="mt-3 grid gap-2">
          <Checkbox
            id="cite-require"
            label="每项风险判断必须显示引用"
            checked={value.citationRequirements.requireCitation}
            onChange={(checked) =>
              onChange({
                ...value,
                citationRequirements: {
                  ...value.citationRequirements,
                  requireCitation: checked,
                },
              })
            }
          />
          <Checkbox
            id="cite-name"
            label="显示文件名称"
            checked={value.citationRequirements.showFileName}
            onChange={(checked) =>
              onChange({
                ...value,
                citationRequirements: {
                  ...value.citationRequirements,
                  showFileName: checked,
                },
              })
            }
          />
          <Checkbox
            id="cite-article"
            label="显示具体条文或规则编号"
            checked={value.citationRequirements.showArticleOrRuleId}
            onChange={(checked) =>
              onChange({
                ...value,
                citationRequirements: {
                  ...value.citationRequirements,
                  showArticleOrRuleId: checked,
                },
              })
            }
          />
          <Checkbox
            id="cite-effect"
            label="显示效力状态"
            checked={value.citationRequirements.showEffectStatus}
            onChange={(checked) =>
              onChange({
                ...value,
                citationRequirements: {
                  ...value.citationRequirements,
                  showEffectStatus: checked,
                },
              })
            }
          />
          <Checkbox
            id="cite-excerpt"
            label="显示原文摘要"
            checked={value.citationRequirements.showExcerpt}
            onChange={(checked) =>
              onChange({
                ...value,
                citationRequirements: {
                  ...value.citationRequirements,
                  showExcerpt: checked,
                },
              })
            }
          />
        </div>
      </fieldset>
    </SettingsSection>
  );
}

function Checkbox({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm text-foreground">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-[var(--accent)]"
      />
      {label}
    </label>
  );
}
