import "server-only";

import { classifyBaseUrlMode } from "@/lib/embedding/base-url-mode";
import { createEmbeddingClient } from "@/lib/embedding/client";
import { getEmbeddingConfig } from "@/lib/embedding/config";
import {
  buildHealthFailureResponse,
  EmbeddingServiceError,
  logEmbeddingHealthFailure,
  mapNativeFetchDiagnostic,
  toEmbeddingServiceError,
  type NativeFetchDiagnostic,
} from "@/lib/embedding/errors";
import type {
  BaseUrlMode,
  EmbeddingHealthResult,
  EmbeddingHealthSuccess,
} from "@/types/embedding";

const TEST_TEXT = "公平竞争审查法律知识检索连接测试";
const FETCH_TIMEOUT_MS = 15_000;

type ProviderErrorBody = {
  error?: {
    code?: unknown;
    type?: unknown;
  };
};

type EmbeddingResponseBody = {
  data?: Array<{
    embedding?: unknown;
  }>;
  model?: unknown;
};

function safeHeaderRequestId(headers: Headers): string | undefined {
  const candidates = ["x-request-id", "x-dashscope-requestid", "request-id"];
  for (const name of candidates) {
    const value = headers.get(name)?.trim();
    if (value && value.length <= 128) {
      return value;
    }
  }
  return undefined;
}

async function runNativeFetchDiagnostic(config: {
  apiKey: string;
  baseURL: string;
  model: string;
  dimensions: 1024;
}): Promise<NativeFetchDiagnostic> {
  const endpoint = `${config.baseURL.replace(/\/+$/, "")}/embeddings`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        input: TEST_TEXT,
        dimensions: config.dimensions,
        encoding_format: "float",
      }),
      signal: controller.signal,
    });

    const requestId = safeHeaderRequestId(response.headers);

    if (!response.ok) {
      let providerCode: string | undefined;
      let providerType: string | undefined;

      try {
        const body = (await response.json()) as ProviderErrorBody;
        providerCode =
          typeof body.error?.code === "string" ? body.error.code : undefined;
        providerType =
          typeof body.error?.type === "string" ? body.error.type : undefined;
      } catch {
        // Ignore malformed error bodies during diagnostic fetch.
      }

      return {
        success: false,
        httpStatus: response.status,
        providerCode,
        providerType,
        requestId,
      };
    }

    let vectorLength: number | undefined;
    try {
      const body = (await response.json()) as EmbeddingResponseBody;
      const embedding = body.data?.[0]?.embedding;
      if (Array.isArray(embedding)) {
        vectorLength = embedding.length;
      }
    } catch {
      return {
        success: false,
        httpStatus: response.status,
        requestId,
      };
    }

    if (vectorLength !== config.dimensions) {
      return {
        success: false,
        httpStatus: response.status,
        requestId,
      };
    }

    return {
      success: true,
      httpStatus: response.status,
      requestId,
      vectorLength,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        success: false,
        networkCode: "ETIMEDOUT",
      };
    }

    const networkError = toEmbeddingServiceError(error);
    return {
      success: false,
      networkCode: networkError.networkCode,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function buildSuccessResult(
  model: string,
  baseUrlMode: BaseUrlMode,
): EmbeddingHealthSuccess {
  return {
    connected: true,
    provider: "阿里云百炼",
    model,
    dimensions: 1024,
    checkedAt: new Date().toISOString(),
    baseUrlMode,
  };
}

export async function runEmbeddingHealthCheck(): Promise<EmbeddingHealthResult> {
  let baseUrlMode: BaseUrlMode = "unknown";

  try {
    const config = getEmbeddingConfig();
    baseUrlMode = classifyBaseUrlMode(config.baseURL);

    if (baseUrlMode === "invalid") {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_CONFIG_MISSING",
        message: "Embedding环境变量配置不完整或格式不正确",
        status: 500,
        stage: "config",
        baseUrlMode,
      });
    }

    let client;
    try {
      client = createEmbeddingClient();
    } catch (error: unknown) {
      throw toEmbeddingServiceError(error, { stage: "client", baseUrlMode });
    }

    let response;
    try {
      response = await client.embeddings.create({
        model: config.model,
        input: TEST_TEXT,
        dimensions: config.dimensions,
        encoding_format: "float",
      });
    } catch (error: unknown) {
      const sdkError = toEmbeddingServiceError(error, {
        stage: "request",
        baseUrlMode,
      });
      const diagnostic = await runNativeFetchDiagnostic(config);
      const refinedError = mapNativeFetchDiagnostic(diagnostic, baseUrlMode);

      const finalError =
        refinedError.code === "EMBEDDING_SDK_ERROR" ||
        refinedError.code !== "EMBEDDING_UNKNOWN_ERROR"
          ? refinedError
          : sdkError;

      logEmbeddingHealthFailure(finalError);
      return buildHealthFailureResponse(finalError, baseUrlMode, "request");
    }

    const embedding = response.data[0]?.embedding;
    if (!Array.isArray(response.data) || response.data.length === 0) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_INVALID_RESPONSE",
        message: "百炼返回的数据结构不符合预期",
        status: 502,
        stage: "response",
        baseUrlMode,
      });
    }

    if (
      !Array.isArray(embedding) ||
      !embedding.every(
        (value) => typeof value === "number" && Number.isFinite(value),
      )
    ) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_INVALID_RESPONSE",
        message: "百炼返回的数据结构不符合预期",
        status: 502,
        stage: "validation",
        baseUrlMode,
      });
    }

    if (embedding.length !== config.dimensions) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_DIMENSION_MISMATCH",
        message: "Embedding返回维度不正确",
        status: 502,
        stage: "validation",
        baseUrlMode,
      });
    }

    return buildSuccessResult(response.model || config.model, baseUrlMode);
  } catch (error: unknown) {
    const safeError = toEmbeddingServiceError(error, { baseUrlMode });
    const stage = safeError.stage ?? "config";
    logEmbeddingHealthFailure(safeError);
    return buildHealthFailureResponse(safeError, baseUrlMode, stage);
  }
}
