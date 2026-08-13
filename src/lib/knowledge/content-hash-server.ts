import { createHash } from "node:crypto";
import { normalizeLegalText } from "@/lib/knowledge/normalize-legal-text";

/**
 * 服务端 SHA-256（小写十六进制）。
 * 先按与浏览器预览相同的规则规范化正文，再哈希。
 */
export function sha256HexServer(text: string): string {
  const normalized = normalizeLegalText(text);
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}
