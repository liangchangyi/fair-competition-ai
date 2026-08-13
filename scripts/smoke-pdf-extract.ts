import { readFileSync } from "node:fs";
import {
  extractPdfPlainText,
  joinPdfPageTextItems,
  PdfTextExtractError,
} from "../src/lib/files/extract-pdf-text";
import {
  normalizeExtractedPolicyText,
  validateExtractedPolicyText,
} from "../src/lib/files/normalize-policy-text";

async function run() {
  const joined = joinPdfPageTextItems([
    { str: "Hello", hasEOL: false },
    { str: "World", hasEOL: true },
    { str: "Next", hasEOL: false },
  ]);
  console.log(
    joined.includes("Hello World") && joined.includes("\nNext")
      ? "PASS"
      : "FAIL",
    "join spacing/newlines",
  );

  const sample = readFileSync("scripts/fixtures/sample-text.pdf");
  const extracted = await extractPdfPlainText(sample);
  const normalized = normalizeExtractedPolicyText(extracted.text);
  validateExtractedPolicyText(normalized.text);
  console.log(
    extracted.pageCount === 2 &&
      normalized.text.includes("Page one") &&
      normalized.text.includes("Page two") &&
      normalized.text.includes("\n")
      ? "PASS"
      : "FAIL",
    "multi-page text extract chars=",
    normalized.characterCount,
  );
  console.log(
    !normalized.text.includes("<script") ? "PASS" : "FAIL",
    "no html",
  );

  const withBlank = await extractPdfPlainText(
    readFileSync("scripts/fixtures/blank-pages-with-text.pdf"),
  );
  console.log(
    withBlank.text.includes("Only page") ? "PASS" : "FAIL",
    "blank page tolerated",
  );

  let ocr = false;
  try {
    await extractPdfPlainText(readFileSync("scripts/fixtures/scan-like.pdf"));
  } catch (error: unknown) {
    ocr =
      error instanceof PdfTextExtractError &&
      error.code === "FILE_EXTRACT_PDF_OCR_REQUIRED";
  }
  console.log(ocr ? "PASS" : "FAIL", "scan-like OCR required");

  let invalid = false;
  try {
    await extractPdfPlainText(readFileSync("scripts/fixtures/corrupt.pdf"));
  } catch (error: unknown) {
    invalid =
      error instanceof PdfTextExtractError &&
      (error.code === "FILE_EXTRACT_PDF_INVALID" ||
        error.code === "FILE_EXTRACT_UNKNOWN_ERROR");
  }
  console.log(invalid ? "PASS" : "FAIL", "corrupt rejected");
}

void run();
