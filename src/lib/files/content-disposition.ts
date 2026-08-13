/**
 * 生成兼容 ASCII 回退与 UTF-8 中文文件名的 Content-Disposition。
 * 符合 RFC 5987：filename 与 filename* 同时提供。
 */
export function sanitizeDownloadFilename(originalFilename: string): string {
  const trimmed = originalFilename.trim().replace(/[\r\n\0]/g, "");
  if (!trimmed) {
    return "download.bin";
  }

  // 去掉路径与注入字符，保留可读名称
  const basename = trimmed
    .replace(/[\\/]/g, "_")
    .replace(/["\\]/g, "_")
    .replace(/[\x00-\x1f\x7f]/g, "");

  if (!basename || basename === "." || basename === "..") {
    return "download.bin";
  }

  return basename.slice(0, 255);
}

function extractExtension(filename: string): string {
  const match = /\.([a-zA-Z0-9]{1,16})$/.exec(filename);
  return match ? match[1].toLowerCase() : "bin";
}

function buildAsciiFallback(filename: string): string {
  const ext = extractExtension(filename);
  const stem = filename.replace(/\.[a-zA-Z0-9]{1,16}$/, "");
  const asciiStem = stem
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);

  const safeStem = asciiStem.length > 0 ? asciiStem : "download";
  return `${safeStem}.${ext}`;
}

/** RFC 5987 percent-encode（UTF-8） */
export function encodeRfc5987Filename(filename: string): string {
  return encodeURIComponent(filename).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function buildAttachmentContentDisposition(
  originalFilename: string,
): string {
  const safeName = sanitizeDownloadFilename(originalFilename);
  const asciiName = buildAsciiFallback(safeName);
  const encoded = encodeRfc5987Filename(safeName);

  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encoded}`;
}

export function parseFilenameFromContentDisposition(
  header: string | null,
): string | null {
  if (!header) return null;

  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // fall through
    }
  }

  const plainMatch = /filename\s*=\s*"([^"]+)"/i.exec(header);
  if (plainMatch?.[1]) {
    return plainMatch[1];
  }

  const plainUnquoted = /filename\s*=\s*([^;]+)/i.exec(header);
  if (plainUnquoted?.[1]) {
    return plainUnquoted[1].trim().replace(/^"|"$/g, "");
  }

  return null;
}
