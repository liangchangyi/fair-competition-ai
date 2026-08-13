import {
  EXCERPT_TRUNCATION_MARK,
  buildSegmentMap,
  normalizeForLocate,
  resolvePolicySegmentExcerpt,
  segmentPolicyText,
} from "../src/lib/review/segment-policy-text";

let passed = 0;
let failed = 0;

function assert(name: string, cond: boolean) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

function stripMark(excerpt: string) {
  return excerpt.endsWith(EXCERPT_TRUNCATION_MARK)
    ? excerpt.slice(0, -EXCERPT_TRUNCATION_MARK.length)
    : excerpt;
}

// 1. extra spaces
{
  const text = "对本地企业给予  专项奖励。";
  const segs = segmentPolicyText(text);
  const map = buildSegmentMap(segs);
  const { excerpt } = resolvePolicySegmentExcerpt({
    segmentIds: ["P1"],
    segmentMap: map,
  });
  assert("extra spaces still locates", text.includes(stripMark(excerpt)));
}

// 2. Windows newlines
{
  const text = "第一段内容。\r\n\r\n第二段奖励条款。";
  const segs = segmentPolicyText(text);
  assert("windows newlines split", segs.length === 2);
  const map = buildSegmentMap(segs);
  const { excerpt } = resolvePolicySegmentExcerpt({
    segmentIds: ["P2"],
    segmentMap: map,
  });
  assert("windows P2 excerpt", excerpt.includes("第二段奖励条款"));
}

// 3. Chinese quote variants for hint locate
{
  const paragraph =
    "前句。对符合条件的企业给予“专项奖励”，不得限定本地。后句。";
  const long = paragraph + "补充说明。".repeat(80);
  const segs = segmentPolicyText(long);
  const map = buildSegmentMap(segs);
  const { excerpt } = resolvePolicySegmentExcerpt({
    segmentIds: ["P1"],
    segmentMap: map,
    excerptHint: '给予"专项奖励"',
  });
  assert("quote normalize locate", excerpt.includes("专项奖励"));
  assert("hint not used as excerpt", excerpt !== '给予"专项奖励"');
  assert("long segment from original", long.includes(stripMark(excerpt)));
}

// 4. valid P ids → server excerpt
{
  const text = "甲段。\n\n乙段。\n\n丙段。";
  const segs = segmentPolicyText(text);
  const map = buildSegmentMap(segs);
  const { excerpt, usedSegmentIds } = resolvePolicySegmentExcerpt({
    segmentIds: ["P3", "P1"],
    segmentMap: map,
  });
  assert("ordered merge", usedSegmentIds.join(",") === "P1,P3");
  assert(
    "server generated",
    excerpt.includes("甲段") && excerpt.includes("丙段"),
  );
}

// 5. rewritten hint ignored
{
  const text = "原文只写专项扶持资金。".repeat(40);
  const segs = segmentPolicyText(text);
  const map = buildSegmentMap(segs);
  const { excerpt } = resolvePolicySegmentExcerpt({
    segmentIds: ["P1"],
    segmentMap: map,
    excerptHint: "模型改写后的扶持表述",
  });
  assert(
    "rewritten hint ignored",
    !excerpt.includes("模型改写") && excerpt.includes("专项扶持资金"),
  );
}

// 6. P99 rejected
{
  const map = buildSegmentMap(segmentPolicyText("仅一段。"));
  let rejected = false;
  try {
    resolvePolicySegmentExcerpt({ segmentIds: ["P99"], segmentMap: map });
  } catch {
    rejected = true;
  }
  assert("reject P99", rejected);
}

// 7. S1 as segment id rejected at resolve (missing)
{
  const map = buildSegmentMap(segmentPolicyText("仅一段。"));
  let rejected = false;
  try {
    resolvePolicySegmentExcerpt({ segmentIds: ["S1"], segmentMap: map });
  } catch {
    rejected = true;
  }
  assert("reject S1 as segment", rejected);
}

// 8. normalize locate
assert(
  "normalize whitespace/quotes",
  normalizeForLocate("a\u3000b\r\n“x”") === 'a b\n"x"',
);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
