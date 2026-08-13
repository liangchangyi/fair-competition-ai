import "server-only";

import type { BaseUrlMode } from "@/types/embedding";

export function classifyBaseUrlMode(baseURL: string): BaseUrlMode {
  if (baseURL.includes("/embeddings")) {
    return "invalid";
  }

  try {
    const hostname = new URL(baseURL).hostname.toLowerCase();

    if (/^[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com$/.test(hostname)) {
      return "workspace-beijing";
    }

    if (hostname === "dashscope.aliyuncs.com") {
      return "public-beijing";
    }

    return "unknown";
  } catch {
    return "invalid";
  }
}
