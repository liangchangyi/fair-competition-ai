import { RISK_LEVELS } from "@/data/settings-demo";
import type { OutputSettings } from "@/types/settings";
import { SettingsSection } from "./settings-section";

type ReviewOutputSettingsPanelProps = {
  value: OutputSettings;
  onChange: (next: OutputSettings) => void;
};

const fieldClassName =
  "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const SECTION_OPTIONS: readonly {
  key: keyof OutputSettings["reportSections"];
  label: string;
}[] = [
  { key: "scope", label: "审查范围" },
  { key: "overview", label: "政策概要" },
  { key: "riskClauses", label: "风险条款" },
  { key: "standards", label: "对应审查标准" },
  { key: "competitionImpact", label: "竞争影响分析" },
  { key: "exceptions", label: "例外规定分析" },
  { key: "missingFacts", label: "需要补充的事实" },
  { key: "suggestions", label: "修改建议" },
  { key: "citations", label: "引用依据" },
  { key: "conclusion", label: "初步结论" },
] as const;

export function ReviewOutputSettingsPanel({
  value,
  onChange,
}: ReviewOutputSettingsPanelProps) {
  return (
    <SettingsSection
      title="审查输出配置"
      description="控制初步审查报告的结构、结论表达与缺失事实处理"
    >
      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          默认报告结构
        </legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SECTION_OPTIONS.map((option) => (
            <Checkbox
              key={option.key}
              id={`report-${option.key}`}
              label={option.label}
              checked={value.reportSections[option.key]}
              onChange={(checked) =>
                onChange({
                  ...value,
                  reportSections: {
                    ...value.reportSections,
                    [option.key]: checked,
                  },
                })
              }
            />
          ))}
        </div>
      </fieldset>

      <div>
        <p className="text-xs font-medium text-foreground">风险等级</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {RISK_LEVELS.map((level) => (
            <li
              key={level}
              className="rounded-sm border border-border bg-background px-2.5 py-1 text-xs text-accent"
            >
              {level}
            </li>
          ))}
        </ul>
        <p
          role="note"
          className="mt-3 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
        >
          系统不得仅凭关键词直接认定政策违法。
        </p>
      </div>

      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          结论表达方式
        </legend>
        <div className="mt-3 space-y-2">
          {(["审慎模式", "一般模式"] as const).map((mode) => (
            <label
              key={mode}
              className="flex items-center gap-2 text-sm text-foreground"
            >
              <input
                type="radio"
                name="conclusion-mode"
                checked={value.conclusionMode === mode}
                onChange={() => onChange({ ...value, conclusionMode: mode })}
                className="accent-[var(--accent)]"
              />
              {mode}
            </label>
          ))}
        </div>
        {value.conclusionMode === "审慎模式" ? (
          <p className="mt-3 text-sm leading-7 text-muted">
            优先使用“可能存在风险”“需要进一步核实”“现有材料不足”等表达。
          </p>
        ) : null}
      </fieldset>

      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          缺失事实处理
        </legend>
        <div className="mt-3 grid gap-2">
          <Checkbox
            id="missing-block"
            label="资料不足时禁止形成确定结论"
            checked={value.missingFactHandling.blockCertainConclusion}
            onChange={(checked) =>
              onChange({
                ...value,
                missingFactHandling: {
                  ...value.missingFactHandling,
                  blockCertainConclusion: checked,
                },
              })
            }
          />
          <Checkbox
            id="missing-list"
            label="自动列出需要补充的事实"
            checked={value.missingFactHandling.listMissingFacts}
            onChange={(checked) =>
              onChange({
                ...value,
                missingFactHandling: {
                  ...value.missingFactHandling,
                  listMissingFacts: checked,
                },
              })
            }
          />
          <Checkbox
            id="missing-exception"
            label="单独显示例外规定证明责任"
            checked={value.missingFactHandling.showExceptionBurden}
            onChange={(checked) =>
              onChange({
                ...value,
                missingFactHandling: {
                  ...value.missingFactHandling,
                  showExceptionBurden: checked,
                },
              })
            }
          />
          <Checkbox
            id="missing-verify"
            label="提醒人工核验引用依据"
            checked={value.missingFactHandling.remindManualVerify}
            onChange={(checked) =>
              onChange({
                ...value,
                missingFactHandling: {
                  ...value.missingFactHandling,
                  remindManualVerify: checked,
                },
              })
            }
          />
        </div>
      </fieldset>

      <div>
        <label
          htmlFor="report-disclaimer"
          className="text-xs font-medium text-foreground"
        >
          报告免责声明
        </label>
        <textarea
          id="report-disclaimer"
          rows={5}
          value={value.disclaimer}
          onChange={(event) =>
            onChange({ ...value, disclaimer: event.target.value })
          }
          className={fieldClassName}
        />
        <p className="mt-2 text-xs text-muted">
          允许本地编辑，当前不会保存到数据库或文件。
        </p>
      </div>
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
