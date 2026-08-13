import "server-only";

import OpenAI from "openai";
import { createFetchWithTimeout } from "@/lib/http/fetch-with-timeout";
import { DEEPSEEK_REQUEST_TIMEOUT_MS } from "@/lib/http/external-request-timeouts";
import { getDeepSeekConfig } from "@/lib/deepseek/config";

export function createDeepSeekClient(): OpenAI {
  const config = getDeepSeekConfig();
  return new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    timeout: DEEPSEEK_REQUEST_TIMEOUT_MS,
    fetch: createFetchWithTimeout(DEEPSEEK_REQUEST_TIMEOUT_MS),
  });
}
