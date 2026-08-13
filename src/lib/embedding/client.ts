import "server-only";

import OpenAI from "openai";
import { createFetchWithTimeout } from "@/lib/http/fetch-with-timeout";
import { EMBEDDING_REQUEST_TIMEOUT_MS } from "@/lib/http/external-request-timeouts";
import { getEmbeddingConfig } from "@/lib/embedding/config";

export function createEmbeddingClient(): OpenAI {
  const config = getEmbeddingConfig();
  return new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    timeout: EMBEDDING_REQUEST_TIMEOUT_MS,
    fetch: createFetchWithTimeout(EMBEDDING_REQUEST_TIMEOUT_MS),
  });
}
