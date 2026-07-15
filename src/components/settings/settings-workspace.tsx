"use client";

import { useMemo, useState } from "react";
import {
  cloneSettings,
  DEFAULT_SETTINGS,
  SETTINGS_PAGE_HINT,
  settingsEqual,
} from "@/data/settings-demo";
import type {
  SettingsFormState,
  SettingsSectionId,
} from "@/types/settings";
import { ModelSettingsPanel } from "./model-settings";
import { RetrievalSettingsPanel } from "./retrieval-settings";
import { ReviewOutputSettingsPanel } from "./review-output-settings";
import { SecuritySettingsPanel } from "./security-settings";
import { SettingsActions } from "./settings-actions";
import { SettingsNav } from "./settings-nav";
import { SystemStatusPanel } from "./system-status";

export function SettingsWorkspace() {
  const [section, setSection] = useState<SettingsSectionId>("model");
  const [settings, setSettings] = useState<SettingsFormState>(() =>
    cloneSettings(DEFAULT_SETTINGS),
  );
  const [savedSettings, setSavedSettings] = useState<SettingsFormState>(() =>
    cloneSettings(DEFAULT_SETTINGS),
  );
  const [saveMessage, setSaveMessage] = useState("");
  const [checkMessage, setCheckMessage] = useState("");

  const dirty = useMemo(
    () => !settingsEqual(settings, savedSettings),
    [settings, savedSettings],
  );

  function updateSettings(next: SettingsFormState) {
    setSettings(next);
    setSaveMessage("");
  }

  function handleSave() {
    setSavedSettings(cloneSettings(settings));
    setSaveMessage("设置已在本地保存（演示）。未写入数据库或配置文件。");
  }

  function handleReset() {
    const defaults = cloneSettings(DEFAULT_SETTINGS);
    setSettings(defaults);
    setSavedSettings(cloneSettings(DEFAULT_SETTINGS));
    setSaveMessage("已恢复为初始演示配置。");
    setCheckMessage("");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
              系统设置
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              配置模型调用、知识检索、审查输出和数据安全参数
            </p>
            <p role="note" className="mt-2 text-xs leading-6 text-muted">
              {SETTINGS_PAGE_HINT}
            </p>
          </div>

          <SettingsActions
            dirty={dirty}
            saveMessage={saveMessage}
            onSave={handleSave}
            onReset={handleReset}
          />
        </div>
      </header>

      <div className="grid gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <SettingsNav active={section} onChange={setSection} />

        <div className="min-w-0">
          {section === "model" ? (
            <ModelSettingsPanel
              value={settings.model}
              onChange={(model) => updateSettings({ ...settings, model })}
              checkMessage={checkMessage}
              onCheck={() =>
                setCheckMessage("当前为静态演示，尚未连接模型服务")
              }
            />
          ) : null}
          {section === "retrieval" ? (
            <RetrievalSettingsPanel
              value={settings.retrieval}
              onChange={(retrieval) =>
                updateSettings({ ...settings, retrieval })
              }
            />
          ) : null}
          {section === "output" ? (
            <ReviewOutputSettingsPanel
              value={settings.output}
              onChange={(output) => updateSettings({ ...settings, output })}
            />
          ) : null}
          {section === "security" ? (
            <SecuritySettingsPanel
              value={settings.security}
              onChange={(security) =>
                updateSettings({ ...settings, security })
              }
            />
          ) : null}
          {section === "status" ? <SystemStatusPanel /> : null}
        </div>
      </div>
    </div>
  );
}
