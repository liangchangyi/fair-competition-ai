import type { ReactNode } from "react";
import type { ModelSettings } from "@/types/settings";
import { SettingsSection } from "./settings-section";
import { SettingsStatusBadge } from "./settings-status-badge";

type ModelSettingsPanelProps = {
  value: ModelSettings;
  onChange: (next: ModelSettings) => void;
  checkMessage: string;
  onCheck: () => void;
};

const fieldClassName =
  "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function ModelSettingsPanel({
  value,
  onChange,
  checkMessage,
  onCheck,
}: ModelSettingsPanelProps) {
  return (
    <SettingsSection
      title="模型配置"
      description="配置未来用于问答和审查的模型服务参数"
    >
      <Field label="模型服务商" htmlFor="model-provider">
        <select
          id="model-provider"
          value={value.provider}
          onChange={(event) =>
            onChange({
              ...value,
              provider: event.target.value as ModelSettings["provider"],
            })
          }
          className={fieldClassName}
        >
          <option value="OpenAI">OpenAI</option>
          <option value="其他兼容API">其他兼容API</option>
          <option value="暂未配置">暂未配置</option>
        </select>
      </Field>

      <Field label="对话模型" htmlFor="chat-model">
        <select
          id="chat-model"
          value={value.chatModel}
          onChange={(event) =>
            onChange({
              ...value,
              chatModel: event.target.value as ModelSettings["chatModel"],
            })
          }
          className={fieldClassName}
        >
          <option value="默认模型">默认模型</option>
          <option value="高精度模型">高精度模型</option>
          <option value="低成本模型">低成本模型</option>
        </select>
      </Field>

      <Field label="Embedding模型" htmlFor="embedding-model">
        <select
          id="embedding-model"
          value={value.embeddingModel}
          onChange={(event) =>
            onChange({
              ...value,
              embeddingModel: event.target
                .value as ModelSettings["embeddingModel"],
            })
          }
          className={fieldClassName}
        >
          <option value="默认Embedding模型">默认Embedding模型</option>
          <option value="高维Embedding模型">高维Embedding模型</option>
          <option value="暂未配置">暂未配置</option>
        </select>
      </Field>

      <div className="rounded-sm border border-border bg-background px-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-foreground">API密钥状态</p>
          <SettingsStatusBadge label={value.apiKeyStatus} tone="warning" />
        </div>
        <p className="mt-2 text-sm leading-6 text-muted">
          API密钥未来只能保存在服务器端环境变量中
        </p>
        <button
          type="button"
          onClick={onCheck}
          className="mt-3 inline-flex h-9 items-center justify-center rounded-sm border border-border bg-surface px-3 text-sm text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          检查配置
        </button>
        {checkMessage ? (
          <p role="status" className="mt-2 text-sm text-accent">
            {checkMessage}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="回答严谨程度" htmlFor="model-rigor">
          <select
            id="model-rigor"
            value={value.rigor}
            onChange={(event) =>
              onChange({
                ...value,
                rigor: event.target.value as ModelSettings["rigor"],
              })
            }
            className={fieldClassName}
          >
            <option value="高">高</option>
            <option value="中">中</option>
            <option value="低">低</option>
          </select>
        </Field>
        <Field label="输出详细程度" htmlFor="model-detail">
          <select
            id="model-detail"
            value={value.detailLevel}
            onChange={(event) =>
              onChange({
                ...value,
                detailLevel: event.target
                  .value as ModelSettings["detailLevel"],
              })
            }
            className={fieldClassName}
          >
            <option value="详细">详细</option>
            <option value="中等">中等</option>
            <option value="简洁">简洁</option>
          </select>
        </Field>
        <Field label="最大引用数量" htmlFor="max-citations">
          <input
            id="max-citations"
            type="number"
            min={1}
            max={20}
            value={value.maxCitations}
            onChange={(event) =>
              onChange({
                ...value,
                maxCitations: Number(event.target.value) || 1,
              })
            }
            className={fieldClassName}
          />
        </Field>
        <Field label="请求超时（秒）" htmlFor="timeout-seconds">
          <input
            id="timeout-seconds"
            type="number"
            min={10}
            max={300}
            value={value.timeoutSeconds}
            onChange={(event) =>
              onChange({
                ...value,
                timeoutSeconds: Number(event.target.value) || 10,
              })
            }
            className={fieldClassName}
          />
        </Field>
      </div>

      <p
        role="note"
        className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
      >
        法律审查场景不建议使用过高的随机性。
      </p>
    </SettingsSection>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-xs font-medium text-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}
