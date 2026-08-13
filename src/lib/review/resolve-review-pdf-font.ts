import "server-only";

import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * 解析 PDF 导出可用的中文字体路径。
 * 优先环境变量，其次项目 assets，再次常见系统字体（本机 macOS 可用 Arial Unicode）。
 */
export function resolveReviewPdfFontPath(): string | null {
  const fromEnv = process.env.REVIEW_PDF_FONT_PATH?.trim();
  if (fromEnv && existsSync(fromEnv)) {
    return fromEnv;
  }

  const projectRoot = /* turbopackIgnore: true */ process.cwd();
  const candidates = [
    join(projectRoot, "assets", "fonts", "NotoSansSC-Regular.otf"),
    join(projectRoot, "assets", "fonts", "NotoSansSC-Regular.ttf"),
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/Library/Fonts/Arial Unicode.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}
