import { readFileSync } from "node:fs";
import mammoth from "mammoth";
import {
  normalizeExtractedPolicyText,
  validateExtractedPolicyText,
} from "../src/lib/files/normalize-policy-text";

async function run() {
  const sample = readFileSync("scripts/fixtures/sample-zh.docx");
  const result = await mammoth.extractRawText({ buffer: sample });
  const normalized = normalizeExtractedPolicyText(result.value);
  validateExtractedPolicyText(normalized.text);

  const hasParagraphs =
    normalized.text.includes("第一段") && normalized.text.includes("第二段");
  console.log(
    hasParagraphs ? "PASS" : "FAIL",
    "sample paragraphs chars=",
    normalized.characterCount,
  );
  console.log(
    !normalized.text.includes("<") && !normalized.text.includes("script")
      ? "PASS"
      : "FAIL",
    "no html",
  );

  const empty = await mammoth.extractRawText({
    buffer: readFileSync("scripts/fixtures/empty.docx"),
  });
  const emptyNormalized = normalizeExtractedPolicyText(empty.value);
  let emptyRejected = false;
  try {
    validateExtractedPolicyText(emptyNormalized.text);
  } catch {
    emptyRejected = true;
  }
  console.log(emptyRejected ? "PASS" : "FAIL", "empty rejected");

  let corruptRejected = false;
  try {
    await mammoth.extractRawText({
      buffer: readFileSync("scripts/fixtures/corrupt.docx"),
    });
  } catch {
    corruptRejected = true;
  }
  console.log(corruptRejected ? "PASS" : "FAIL", "corrupt rejected");
}

void run();
