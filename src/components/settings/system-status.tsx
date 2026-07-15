"use client";

import { useState } from "react";
import { SYSTEM_STATUS_DEMO } from "@/data/settings-demo";
import { SettingsSection } from "./settings-section";
import {
  SettingsStatusBadge,
  serviceStatusTone,
} from "./settings-status-badge";

export function SystemStatusPanel() {
  const [checkMessage, setCheckMessage] = useState("");

  return (
    <SettingsSection
      title="系统状态"
      description="展示演示环境连接情况与配置检查结果"
    >
      <div>
        <h3 className="text-xs font-medium text-foreground">应用状态</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {SYSTEM_STATUS_DEMO.services.map((service) => (
            <li
              key={service.label}
              className="flex items-center justify-between gap-3 rounded-sm border border-border bg-background px-3 py-2.5"
            >
              <span className="text-sm text-foreground">{service.label}</span>
              <SettingsStatusBadge
                label={service.status}
                tone={serviceStatusTone(service.status)}
              />
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-xs font-medium text-foreground">当前版本</h3>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {SYSTEM_STATUS_DEMO.versions.map((item) => (
            <div
              key={item.label}
              className="rounded-sm border border-border bg-background px-3 py-2.5"
            >
              <dt className="text-xs text-muted">{item.label}</dt>
              <dd className="mt-1 text-sm text-foreground">{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div>
        <h3 className="text-xs font-medium text-foreground">环境变量检查</h3>
        <p className="mt-2 text-xs leading-6 text-muted">
          仅展示变量名称与配置状态，不会读取或显示任何真实密钥内容。
        </p>
        <ul className="mt-3 space-y-2">
          {SYSTEM_STATUS_DEMO.envChecks.map((item) => (
            <li
              key={item.name}
              className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-background px-3 py-2.5"
            >
              <code className="text-sm text-foreground">{item.name}</code>
              <SettingsStatusBadge label={item.status} tone="warning" />
            </li>
          ))}
        </ul>
      </div>

      <div>
        <button
          type="button"
          onClick={() =>
            setCheckMessage("静态界面运行正常，外部服务尚未连接。")
          }
          className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          运行系统检查
        </button>
        {checkMessage ? (
          <p role="status" className="mt-3 text-sm text-accent">
            {checkMessage}
          </p>
        ) : null}
      </div>
    </SettingsSection>
  );
}
