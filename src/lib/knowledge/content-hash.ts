import { normalizeLegalText } from "@/lib/knowledge/normalize-legal-text";

/**
 * 使用浏览器原生 Web Crypto 计算 SHA-256（小写十六进制）。
 * 不安装第三方哈希依赖；不支持时抛出明确错误。
 * 计算前先规范化，与服务端哈希逻辑保持一致。
 */
export async function sha256Hex(text: string): Promise<string> {
  if (
    typeof globalThis.crypto === "undefined" ||
    typeof globalThis.crypto.subtle === "undefined"
  ) {
    throw new Error("当前环境不支持Web Crypto，无法计算正文哈希。");
  }

  const normalized = normalizeLegalText(text);
  const data = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  const bytes = Array.from(new Uint8Array(digest));
  return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
