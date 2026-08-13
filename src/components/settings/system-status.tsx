"use client";

import { useState } from "react";
import { SYSTEM_STATUS_DEMO } from "@/data/settings-demo";
import { SettingsSection } from "./settings-section";
import {
  SettingsStatusBadge,
  serviceStatusTone,
} from "./settings-status-badge";

type ServiceConnectionStatus = "未连接" | "正在检查" | "已连接";

type DatabaseCheckApiResponse =
  | {
      connected: true;
      authenticated: true;
      status: string;
      checkedAt: string;
    }
  | {
      connected: false;
      authenticated?: false;
      code: string;
      error: string;
      status?: number;
    };

type ModelCheckApiResponse =
  | {
      connected: true;
      provider: "DeepSeek";
      model: string;
      checkedAt: string;
    }
  | {
      connected: false;
      code: string;
      message: string;
      providerStatus?: number;
      providerCode?: string;
      requestId?: string;
    };

type EmbeddingCheckApiResponse =
  | {
      connected: true;
      provider: "阿里云百炼";
      model: string;
      dimensions: 1024;
      checkedAt: string;
      baseUrlMode: string;
    }
  | {
      connected: false;
      provider: "阿里云百炼";
      model: string;
      dimensions: 1024;
      code: string;
      message: string;
      stage: string;
      baseUrlMode: string;
      errorName?: string;
      providerStatus?: number;
      providerCode?: string;
      providerType?: string;
      networkCode?: string;
      requestId?: string;
    };

type StorageCheckApiResponse =
  | {
      connected: true;
      provider: "Supabase Storage";
      bucket: string;
      visibility: "private";
      checkedAt: string;
    }
  | {
      connected: false;
      code: string;
      message: string;
    };

export function SystemStatusPanel() {
  const [databaseStatus, setDatabaseStatus] =
    useState<ServiceConnectionStatus>("未连接");
  const [modelStatus, setModelStatus] =
    useState<ServiceConnectionStatus>("未连接");
  const [embeddingStatus, setEmbeddingStatus] =
    useState<ServiceConnectionStatus>("未连接");
  const [storageStatus, setStorageStatus] =
    useState<ServiceConnectionStatus>("未连接");
  const [checkedAt, setCheckedAt] = useState<string>("当前演示时间");
  const [databaseDetails, setDatabaseDetails] = useState<{
    status: string;
    checkedAt: string;
  } | null>(null);
  const [databaseFailure, setDatabaseFailure] = useState<{
    code: string;
    message: string;
    status?: number;
  } | null>(null);
  const [modelDetails, setModelDetails] = useState<{
    provider: string;
    model: string;
    checkedAt: string;
  } | null>(null);
  const [modelFailure, setModelFailure] = useState<{
    code: string;
    message: string;
    providerStatus?: number;
    providerCode?: string;
    requestId?: string;
  } | null>(null);
  const [embeddingDetails, setEmbeddingDetails] = useState<{
    provider: string;
    model: string;
    dimensions: number;
    checkedAt: string;
  } | null>(null);
  const [embeddingFailure, setEmbeddingFailure] = useState<{
    code: string;
    message: string;
    stage: string;
    baseUrlMode: string;
    errorName?: string;
    providerStatus?: number;
    providerCode?: string;
    providerType?: string;
    networkCode?: string;
    requestId?: string;
  } | null>(null);
  const [storageDetails, setStorageDetails] = useState<{
    provider: string;
    bucket: string;
    visibility: string;
    checkedAt: string;
  } | null>(null);
  const [storageFailure, setStorageFailure] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [checkMessage, setCheckMessage] = useState("");
  const [checking, setChecking] = useState(false);

  async function handleSystemCheck() {
    setChecking(true);
    setDatabaseStatus("正在检查");
    setModelStatus("正在检查");
    setEmbeddingStatus("正在检查");
    setStorageStatus("正在检查");
    setDatabaseDetails(null);
    setDatabaseFailure(null);
    setModelDetails(null);
    setModelFailure(null);
    setEmbeddingDetails(null);
    setEmbeddingFailure(null);
    setStorageDetails(null);
    setStorageFailure(null);
    setCheckMessage("正在独立检查数据库、模型API、Embedding服务和文件存储");

    const [databaseResult, modelResult, embeddingResult, storageResult] =
      await Promise.allSettled([
        fetch("/api/system/supabase-check", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }).then(
          async (response) =>
            (await response.json()) as DatabaseCheckApiResponse,
        ),
        fetch("/api/system/model-check", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }).then(
          async (response) => (await response.json()) as ModelCheckApiResponse,
        ),
        fetch("/api/system/embedding-check", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }).then(
          async (response) =>
            (await response.json()) as EmbeddingCheckApiResponse,
        ),
        fetch("/api/system/storage-check", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }).then(
          async (response) =>
            (await response.json()) as StorageCheckApiResponse,
        ),
      ]);

    let databaseConnected = false;
    if (databaseResult.status === "fulfilled") {
      const payload = databaseResult.value;
      if (payload.connected) {
        databaseConnected = true;
        setDatabaseStatus("已连接");
        setCheckedAt(payload.checkedAt);
        setDatabaseDetails({
          status: payload.status,
          checkedAt: payload.checkedAt,
        });
        setDatabaseFailure(null);
      } else {
        setDatabaseStatus("未连接");
        setDatabaseFailure({
          code: payload.code,
          message: payload.error,
          status: payload.status,
        });
      }
    } else {
      setDatabaseStatus("未连接");
      setDatabaseFailure({
        code: "SUPABASE_NETWORK_ERROR",
        message: "无法连接Supabase项目，请检查网络和项目配置",
        status: 503,
      });
    }

    let modelConnected = false;
    if (modelResult.status === "fulfilled") {
      const payload = modelResult.value;
      if (payload.connected) {
        modelConnected = true;
        setModelStatus("已连接");
        setModelDetails({
          provider: payload.provider,
          model: payload.model,
          checkedAt: payload.checkedAt,
        });
        setModelFailure(null);
      } else {
        setModelStatus("未连接");
        setModelDetails(null);
        setModelFailure({
          code: payload.code,
          message: payload.message,
          providerStatus: payload.providerStatus,
          providerCode: payload.providerCode,
          requestId: payload.requestId,
        });
      }
    } else {
      setModelStatus("未连接");
      setModelDetails(null);
      setModelFailure({
        code: "DEEPSEEK_UNKNOWN_ERROR",
        message: "出现尚未识别的本地异常",
      });
    }

    let embeddingConnected = false;
    if (embeddingResult.status === "fulfilled") {
      const payload = embeddingResult.value;
      if (payload.connected) {
        embeddingConnected = true;
        setEmbeddingStatus("已连接");
        setEmbeddingDetails({
          provider: payload.provider,
          model: payload.model,
          dimensions: payload.dimensions,
          checkedAt: payload.checkedAt,
        });
        setEmbeddingFailure(null);
      } else {
        setEmbeddingStatus("未连接");
        setEmbeddingDetails(null);
        setEmbeddingFailure({
          code: payload.code,
          message: payload.message,
          stage: payload.stage,
          baseUrlMode: payload.baseUrlMode,
          errorName: payload.errorName,
          providerStatus: payload.providerStatus,
          providerCode: payload.providerCode,
          providerType: payload.providerType,
          networkCode: payload.networkCode,
          requestId: payload.requestId,
        });
      }
    } else {
      setEmbeddingStatus("未连接");
      setEmbeddingDetails(null);
      setEmbeddingFailure({
        code: "EMBEDDING_UNKNOWN_ERROR",
        message: "出现尚未识别的本地异常",
        stage: "request",
        baseUrlMode: "unknown",
      });
    }

    let storageConnected = false;
    if (storageResult.status === "fulfilled") {
      const payload = storageResult.value;
      if (payload.connected) {
        storageConnected = true;
        setStorageStatus("已连接");
        setStorageDetails({
          provider: payload.provider,
          bucket: payload.bucket,
          visibility: payload.visibility === "private" ? "私有" : payload.visibility,
          checkedAt: payload.checkedAt,
        });
        setStorageFailure(null);
        setCheckedAt(payload.checkedAt);
      } else {
        setStorageStatus("未连接");
        setStorageDetails(null);
        setStorageFailure({
          code: payload.code,
          message: payload.message,
        });
      }
    } else {
      setStorageStatus("未连接");
      setStorageDetails(null);
      setStorageFailure({
        code: "STORAGE_UNKNOWN_ERROR",
        message: "文件存储检查失败",
      });
    }

    const databaseSummary = databaseConnected ? "数据库：已连接" : "数据库：未连接";
    const modelSummary = modelConnected ? "模型API：已连接" : "模型API：未连接";
    const embeddingSummary = embeddingConnected
      ? "Embedding服务：已连接"
      : "Embedding服务：未连接";
    const storageSummary = storageConnected
      ? "文件存储：已连接"
      : "文件存储：未连接";
    setCheckMessage(
      `${databaseSummary}；${modelSummary}；${embeddingSummary}；${storageSummary}`,
    );

    setChecking(false);
  }

  const services = SYSTEM_STATUS_DEMO.services.map((service) => {
    if (service.label === "数据库") {
      return { ...service, status: databaseStatus };
    }
    if (service.label === "模型API") {
      return { ...service, status: modelStatus };
    }
    if (service.label === "Embedding服务") {
      return { ...service, status: embeddingStatus };
    }
    if (service.label === "文件存储") {
      return { ...service, status: storageStatus };
    }
    return service;
  });

  const versions = SYSTEM_STATUS_DEMO.versions.map((item) => {
    if (item.label === "最后检查时间") {
      return { ...item, value: checkedAt };
    }
    return item;
  });

  return (
    <SettingsSection
      title="系统状态"
      description="展示演示环境连接情况与配置检查结果"
    >
      <div>
        <h3 className="text-xs font-medium text-foreground">模型API详情</h3>
        {modelDetails ? (
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <StatusDetail label="服务商" value={modelDetails.provider} />
            <StatusDetail label="模型" value={modelDetails.model} />
            <StatusDetail
              label="最后检查时间"
              value={modelDetails.checkedAt}
            />
          </dl>
        ) : (
          <p className="mt-2 text-xs leading-6 text-muted">
            运行系统检查后仅显示服务商、模型和检查时间。
          </p>
        )}
        {modelFailure ? (
          <dl className="mt-3 grid gap-2 rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-3 text-sm text-[#7a3030]">
            <StatusDetail label="安全错误代码" value={modelFailure.code} />
            <StatusDetail label="错误说明" value={modelFailure.message} />
            {modelFailure.providerStatus !== undefined ? (
              <StatusDetail
                label="HTTP状态码"
                value={String(modelFailure.providerStatus)}
              />
            ) : null}
            {modelFailure.providerCode ? (
              <StatusDetail
                label="供应商错误代码"
                value={modelFailure.providerCode}
              />
            ) : null}
            {modelFailure.requestId ? (
              <StatusDetail label="Request ID" value={modelFailure.requestId} />
            ) : null}
          </dl>
        ) : null}
      </div>

      <div>
        <h3 className="text-xs font-medium text-foreground">Embedding详情</h3>
        {embeddingDetails ? (
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <StatusDetail label="服务商" value={embeddingDetails.provider} />
            <StatusDetail label="模型" value={embeddingDetails.model} />
            <StatusDetail
              label="维度"
              value={String(embeddingDetails.dimensions)}
            />
            <StatusDetail
              label="最后检查时间"
              value={embeddingDetails.checkedAt}
            />
          </dl>
        ) : (
          <p className="mt-2 text-xs leading-6 text-muted">
            运行系统检查后仅显示服务商、模型、维度和检查时间。
          </p>
        )}
        {embeddingFailure ? (
          <dl className="mt-3 grid gap-2 rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-3 text-sm text-[#7a3030]">
            <StatusDetail label="安全错误代码" value={embeddingFailure.code} />
            <StatusDetail label="错误说明" value={embeddingFailure.message} />
            <StatusDetail label="失败阶段" value={embeddingFailure.stage} />
            {embeddingFailure.errorName ? (
              <StatusDetail label="错误类型名称" value={embeddingFailure.errorName} />
            ) : null}
            {embeddingFailure.providerStatus !== undefined ? (
              <StatusDetail
                label="HTTP状态码"
                value={String(embeddingFailure.providerStatus)}
              />
            ) : null}
            {embeddingFailure.providerCode ? (
              <StatusDetail
                label="供应商错误代码"
                value={embeddingFailure.providerCode}
              />
            ) : null}
            {embeddingFailure.networkCode ? (
              <StatusDetail
                label="网络错误代码"
                value={embeddingFailure.networkCode}
              />
            ) : null}
            <StatusDetail label="Base URL模式" value={embeddingFailure.baseUrlMode} />
            {embeddingFailure.requestId ? (
              <StatusDetail label="Request ID" value={embeddingFailure.requestId} />
            ) : null}
          </dl>
        ) : null}
      </div>

      <div>
        <h3 className="text-xs font-medium text-foreground">文件存储详情</h3>
        {storageDetails ? (
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <StatusDetail label="服务商" value={storageDetails.provider} />
            <StatusDetail label="Bucket" value={storageDetails.bucket} />
            <StatusDetail label="可见性" value={storageDetails.visibility} />
            <StatusDetail
              label="最后检查时间"
              value={storageDetails.checkedAt}
            />
          </dl>
        ) : (
          <p className="mt-2 text-xs leading-6 text-muted">
            运行系统检查后仅显示服务商、Bucket、可见性和检查时间。
          </p>
        )}
        {storageFailure ? (
          <dl className="mt-3 grid gap-2 rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-3 text-sm text-[#7a3030]">
            <StatusDetail label="安全错误代码" value={storageFailure.code} />
            <StatusDetail label="错误说明" value={storageFailure.message} />
          </dl>
        ) : null}
      </div>

      <div>
        <h3 className="text-xs font-medium text-foreground">数据库诊断</h3>
        {databaseDetails ? (
          <dl className="mt-3 grid gap-2 sm:grid-cols-3">
            <StatusDetail label="数据库" value="已连接" />
            <StatusDetail label="状态" value={databaseDetails.status} />
            <StatusDetail
              label="最后检查时间"
              value={databaseDetails.checkedAt}
            />
          </dl>
        ) : databaseFailure ? (
          <dl className="mt-3 grid gap-2 rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-3 text-sm text-[#7a3030]">
            <StatusDetail label="安全错误代码" value={databaseFailure.code} />
            <StatusDetail label="错误说明" value={databaseFailure.message} />
            {databaseFailure.status !== undefined ? (
              <StatusDetail
                label="HTTP状态码"
                value={String(databaseFailure.status)}
              />
            ) : null}
          </dl>
        ) : (
          <p className="mt-2 text-xs leading-6 text-muted">
            运行系统检查后显示数据库连接诊断。
          </p>
        )}
      </div>

      <div>
        <h3 className="text-xs font-medium text-foreground">应用状态</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {services.map((service) => (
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
          {versions.map((item) => (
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
          onClick={() => {
            void handleSystemCheck();
          }}
          disabled={checking}
          className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:text-muted"
        >
          {checking ? "正在检查" : "运行系统检查"}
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

function StatusDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border border-border bg-background px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm text-foreground">{value}</dd>
    </div>
  );
}
