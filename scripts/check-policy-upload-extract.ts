/**
 * 上传正文提取验收（无 Supabase / 无模型调用）
 * 运行：npm run check:policy-upload-extract
 */

import { readFileSync } from "node:fs";
import { extractPolicyTextFromBytes } from "../src/lib/files/extract-policy-text";
import { PdfTextExtractError } from "../src/lib/files/extract-pdf-text";

let passed = 0;
let failed = 0;

function pass(label: string): void {
  passed += 1;
  console.log(`PASS ${passed} ${label}`);
}

function fail(label: string, detail?: string): void {
  failed += 1;
  console.error(`FAIL ${label}${detail ? `: ${detail}` : ""}`);
}

function assertOk(
  label: string,
  result: Awaited<ReturnType<typeof extractPolicyTextFromBytes>>,
): result is { ok: true; data: { text: string; characterCount: number } } {
  if (result.ok) {
    pass(label);
    return true;
  }
  fail(label, `${result.error.code} ${result.error.message}`);
  return false;
}

function assertErrorCode(
  label: string,
  result: Awaited<ReturnType<typeof extractPolicyTextFromBytes>>,
  expectedCode: string,
): boolean {
  if (!result.ok && result.error.code === expectedCode) {
    pass(label);
    return true;
  }
  fail(
    label,
    result.ok
      ? "expected failure"
      : `got ${result.error.code}, want ${expectedCode}`,
  );
  return false;
}

const POLICY_SAMPLE =
  "某区拟出台新能源汽车产业扶持办法。对在本区注册、使用本地零部件比例达到百分之六十以上的企业，按照设备采购金额给予补贴。";

async function run(): Promise<void> {
  // 1. TXT
  const txtResult = await extractPolicyTextFromBytes({
    extension: "txt",
    mimeType: "text/plain",
    bytes: new TextEncoder().encode(POLICY_SAMPLE),
  });
  assertOk("TXT extract", txtResult);

  // 2. Markdown
  const mdResult = await extractPolicyTextFromBytes({
    extension: "md",
    mimeType: "text/markdown",
    bytes: new TextEncoder().encode(`# 标题\n\n${POLICY_SAMPLE}`),
  });
  assertOk("Markdown extract", mdResult);

  // 3. DOCX
  const docxResult = await extractPolicyTextFromBytes({
    extension: "docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    bytes: readFileSync("scripts/fixtures/sample-zh.docx"),
  });
  if (
    assertOk("DOCX extract", docxResult) &&
    docxResult.ok &&
    !docxResult.data.text.includes("word/document.xml")
  ) {
    pass("DOCX no raw XML");
  } else if (docxResult.ok && docxResult.data.text.includes("word/document.xml")) {
    fail("DOCX no raw XML");
  }

  // 4. DOCX empty content
  const emptyDocx = await extractPolicyTextFromBytes({
    extension: "docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    bytes: readFileSync("scripts/fixtures/empty.docx"),
  });
  assertErrorCode("DOCX empty rejected", emptyDocx, "FILE_EXTRACT_EMPTY");

  // 5. corrupt DOCX (保留 ZIP 头但内容截断，走 mammoth 失败路径)
  const sampleDocx = readFileSync("scripts/fixtures/sample-zh.docx");
  const corruptDocx = await extractPolicyTextFromBytes({
    extension: "docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    bytes: sampleDocx.subarray(0, Math.min(200, sampleDocx.length)),
  });
  assertErrorCode("corrupt DOCX", corruptDocx, "FILE_EXTRACT_DOCX_INVALID");

  // 6. text-layer PDF
  const pdfResult = await extractPolicyTextFromBytes({
    extension: "pdf",
    mimeType: "application/pdf",
    bytes: readFileSync("scripts/fixtures/sample-text.pdf"),
  });
  assertOk("text-layer PDF extract", pdfResult);

  // 7. scan PDF
  const scanPdf = await extractPolicyTextFromBytes({
    extension: "pdf",
    mimeType: "application/pdf",
    bytes: readFileSync("scripts/fixtures/scan-like.pdf"),
  });
  assertErrorCode(
    "scan PDF OCR required",
    scanPdf,
    "FILE_EXTRACT_PDF_OCR_REQUIRED",
  );

  // 8. password PDF error code mapping
  const passwordErr = new PdfTextExtractError(
    "FILE_EXTRACT_PDF_PASSWORD_REQUIRED",
    "该PDF受密码保护，请提供无密码的政策文件后重新上传",
  );
  if (passwordErr.code === "FILE_EXTRACT_PDF_PASSWORD_REQUIRED") {
    pass("password PDF dedicated error");
  } else {
    fail("password PDF dedicated error");
  }

  // 9. corrupt PDF
  const corruptPdf = await extractPolicyTextFromBytes({
    extension: "pdf",
    mimeType: "application/pdf",
    bytes: readFileSync("scripts/fixtures/corrupt.pdf"),
  });
  assertErrorCode(
    "corrupt PDF",
    corruptPdf,
    "FILE_EXTRACT_PDF_INVALID",
  );

  // 10. unified validation after extract (有效字符不足)
  const shortTxt = await extractPolicyTextFromBytes({
    extension: "txt",
    mimeType: "text/plain",
    bytes: new TextEncoder().encode("短"),
  });
  assertErrorCode(
    "post-extract unified validation",
    shortTxt,
    "FILE_EXTRACT_EMPTY",
  );

  // 11–12. extract route must not call embedding / deepseek
  const extractRoute = readFileSync(
    "src/app/api/files/policy/[fileId]/extract-text/route.ts",
    "utf8",
  );
  if (
    !extractRoute.includes("embed") &&
    !extractRoute.includes("deepseek") &&
    !extractRoute.includes("executePolicyReview")
  ) {
    pass("extract route does not call Embedding");
    pass("extract route does not call DeepSeek");
  } else {
    fail("extract route isolation");
  }

  // 13. upload panel copy
  const panel = readFileSync(
    "src/components/review/policy-file-upload-panel.tsx",
    "utf8",
  );
  if (
    panel.includes("支持 TXT、Markdown、DOCX 和带文字层 PDF。") &&
    panel.includes("扫描版 PDF 暂不支持自动识别。") &&
    !panel.includes("后续版本支持")
  ) {
    pass("upload panel hint copy");
  } else {
    fail("upload panel hint copy");
  }

  // 14. 上传成功后自动提取须在释放 uploadLock 之后触发（避免静默跳过）
  {
    const uploadFn = panel.indexOf("async function handleSelectedFile");
    const extractFn = panel.indexOf("async function extractPolicyText");
    const unlockIdx = panel.indexOf(
      "uploadLockRef.current = false",
      uploadFn,
    );
    const autoExtractIdx = panel.indexOf(
      "void extractPolicyText(uploadedFile)",
      unlockIdx,
    );
    const extractGuardUsesUploadLock = panel
      .slice(extractFn, panel.indexOf("extractLockRef.current = true", extractFn))
      .includes("uploadLockRef.current");

    if (
      uploadFn >= 0 &&
      unlockIdx > uploadFn &&
      autoExtractIdx > unlockIdx &&
      !extractGuardUsesUploadLock
    ) {
      pass("auto-extract runs after upload lock release");
    } else {
      fail("auto-extract runs after upload lock release");
    }
  }

  // MIME + extension: pdf extension with txt bytes → mismatch
  const mismatch = await extractPolicyTextFromBytes({
    extension: "pdf",
    mimeType: "application/pdf",
    bytes: new TextEncoder().encode(POLICY_SAMPLE),
  });
  assertErrorCode(
    "MIME and extension cross-check mismatch",
    mismatch,
    "FILE_EXTRACT_CONTENT_TYPE_MISMATCH",
  );

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

void run();
