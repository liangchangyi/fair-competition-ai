import { UPLOAD_LIMITS } from "@/data/settings-demo";
import type { SecuritySettings } from "@/types/settings";
import { SettingsSection } from "./settings-section";

type SecuritySettingsPanelProps = {
  value: SecuritySettings;
  onChange: (next: SecuritySettings) => void;
};

export function SecuritySettingsPanel({
  value,
  onChange,
}: SecuritySettingsPanelProps) {
  return (
    <SettingsSection
      title="数据安全配置"
      description="约束敏感材料处理、上传限制、保存策略与日志边界"
    >
      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          敏感材料提醒
        </legend>
        <div className="mt-3 grid gap-2">
          <Checkbox
            id="sec-state"
            label="禁止上传国家秘密"
            checked={value.sensitiveReminders.noStateSecrets}
            onChange={(checked) =>
              onChange({
                ...value,
                sensitiveReminders: {
                  ...value.sensitiveReminders,
                  noStateSecrets: checked,
                },
              })
            }
          />
          <Checkbox
            id="sec-trade"
            label="禁止上传未经授权的商业秘密"
            checked={value.sensitiveReminders.noTradeSecrets}
            onChange={(checked) =>
              onChange({
                ...value,
                sensitiveReminders: {
                  ...value.sensitiveReminders,
                  noTradeSecrets: checked,
                },
              })
            }
          />
          <Checkbox
            id="sec-personal"
            label="禁止上传个人敏感信息"
            checked={value.sensitiveReminders.noPersonalSensitive}
            onChange={(checked) =>
              onChange({
                ...value,
                sensitiveReminders: {
                  ...value.sensitiveReminders,
                  noPersonalSensitive: checked,
                },
              })
            }
          />
          <Checkbox
            id="sec-client"
            label="禁止上传未经授权的客户材料"
            checked={value.sensitiveReminders.noUnauthorizedClientData}
            onChange={(checked) =>
              onChange({
                ...value,
                sensitiveReminders: {
                  ...value.sensitiveReminders,
                  noUnauthorizedClientData: checked,
                },
              })
            }
          />
        </div>
      </fieldset>

      <div className="rounded-sm border border-border bg-background px-4 py-4">
        <p className="text-xs font-medium text-foreground">文件上传限制</p>
        <dl className="mt-3 space-y-1 text-sm leading-7 text-muted">
          <div>允许格式：{UPLOAD_LIMITS.formats}</div>
          <div>单文件最大：{UPLOAD_LIMITS.maxSize}</div>
          <div>扫描PDF：{UPLOAD_LIMITS.pdf}</div>
          <div>Word文件：{UPLOAD_LIMITS.word}</div>
        </dl>
      </div>

      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          数据保存策略
        </legend>
        <div className="mt-3 space-y-2">
          {(
            [
              "仅保存审查结果，不保存原始文本",
              "保存原始文本和审查结果",
              "不保存任何审查记录",
            ] as const
          ).map((option) => (
            <label
              key={option}
              className="flex items-center gap-2 text-sm text-foreground"
            >
              <input
                type="radio"
                name="retention-policy"
                checked={value.retentionPolicy === option}
                onChange={() =>
                  onChange({ ...value, retentionPolicy: option })
                }
                className="accent-[var(--accent)]"
              />
              {option}
            </label>
          ))}
        </div>
        <p className="mt-3 text-xs leading-6 text-muted">
          当前仅为界面演示，不会影响历史记录页。
        </p>
      </fieldset>

      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          日志设置
        </legend>
        <div className="mt-3 grid gap-2">
          <Checkbox
            id="log-key"
            label="不在日志中记录API密钥"
            checked={value.logging.noApiKeyInLogs}
            onChange={(checked) =>
              onChange({
                ...value,
                logging: { ...value.logging, noApiKeyInLogs: checked },
              })
            }
          />
          <Checkbox
            id="log-policy"
            label="不在日志中记录完整政策原文"
            checked={value.logging.noFullPolicyInLogs}
            onChange={(checked) =>
              onChange({
                ...value,
                logging: { ...value.logging, noFullPolicyInLogs: checked },
              })
            }
          />
          <Checkbox
            id="log-identity"
            label="对用户标识进行最小化处理"
            checked={value.logging.minimizeUserIdentity}
            onChange={(checked) =>
              onChange({
                ...value,
                logging: { ...value.logging, minimizeUserIdentity: checked },
              })
            }
          />
          <Checkbox
            id="log-prompt"
            label="记录模型和提示词版本"
            checked={value.logging.recordPromptVersion}
            onChange={(checked) =>
              onChange({
                ...value,
                logging: { ...value.logging, recordPromptVersion: checked },
              })
            }
          />
        </div>
      </fieldset>

      <p
        role="note"
        className="rounded-sm border border-border bg-[#e8eef5] px-4 py-3 text-sm leading-7 text-accent"
      >
        未来接入Supabase和模型API后，高权限密钥必须仅在服务器端使用，不能进入浏览器代码或Git仓库。
      </p>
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
