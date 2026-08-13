/**
 * 政策审查输入文本统一校验验收脚本（无数据库 / 无模型）。
 * 运行：npm run check:review-input
 */

import {
  MAX_POLICY_INPUT_LENGTH,
  MIN_POLICY_INPUT_LENGTH,
  normalizePolicyInput,
  validatePolicyInput,
} from "../src/lib/review/validate-policy-input";

const VALID_ZH_POLICY =
  "第一条　为规范公平竞争审查工作，制定本办法。第二条　行政机关以及法律、法规授权的具有管理公共事务职能的组织，在制定涉及市场主体经济活动的政策措施时，应当进行公平竞争审查。";

const VALID_EN_POLICY =
  "Section 1. This policy establishes fair competition review requirements for all market participants. Section 2. Agencies shall assess whether proposed measures unduly restrict competition before adoption.";

let passed = 0;
let failed = 0;

function assert(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function repeat(char: string, count: number): string {
  return char.repeat(count);
}

type ReviewPipelineGate = {
  createTaskCalled: boolean;
  modelCalled: boolean;
};

function simulateReviewPipeline(rawText: string): ReviewPipelineGate {
  const gate: ReviewPipelineGate = {
    createTaskCalled: false,
    modelCalled: false,
  };
  const validation = validatePolicyInput(rawText);
  if (!validation.valid) {
    return gate;
  }
  gate.createTaskCalled = true;
  gate.modelCalled = true;
  return gate;
}

// 1. 正常中文政策文本通过
{
  const result = validatePolicyInput(VALID_ZH_POLICY);
  assert("1 valid Chinese policy passes", result.valid === true);
}

// 2. 正常英文文本通过
{
  const result = validatePolicyInput(VALID_EN_POLICY);
  assert("2 valid English policy passes", result.valid === true);
}

// 3. Windows 换行规范化
{
  const normalized = normalizePolicyInput("第一条\r\n第二条\r第三条");
  assert(
    "3 Windows line endings normalized",
    normalized === "第一条\n第二条\n第三条",
  );
}

// 4. BOM 删除
{
  const normalized = normalizePolicyInput(`\uFEFF${VALID_ZH_POLICY}`);
  assert("4 BOM removed", !normalized.startsWith("\uFEFF"));
}

// 5. 全角空格处理
{
  const normalized = normalizePolicyInput("第一条　本地企业　支持");
  assert(
    "5 full-width spaces normalized",
    normalized.includes("第一条 本地企业 支持"),
  );
}

// 6. 空字符串拒绝
{
  const result = validatePolicyInput("");
  assert(
    "6 empty string rejected",
    !result.valid && result.code === "REVIEW_INPUT_EMPTY",
  );
}

// 7. 全是空格拒绝
{
  const result = validatePolicyInput("   \n\t  ");
  assert(
    "7 whitespace-only rejected",
    !result.valid && result.code === "REVIEW_INPUT_EMPTY",
  );
}

// 8. 文本过短拒绝
{
  const result = validatePolicyInput("短文本");
  assert(
    "8 too short rejected",
    !result.valid && result.code === "REVIEW_INPUT_TOO_SHORT",
  );
}

// 9. 正好达到最大长度通过
{
  const filler = repeat("政", MAX_POLICY_INPUT_LENGTH - 2);
  const exact = `第${filler}条`;
  assert(
    "9 exact max length length check",
    exact.length === MAX_POLICY_INPUT_LENGTH,
  );
  const result = validatePolicyInput(exact);
  assert(
    "9 exact max length passes",
    result.valid === true && result.characterCount === MAX_POLICY_INPUT_LENGTH,
  );
}

// 10. 超过最大长度拒绝
{
  const result = validatePolicyInput(repeat("政", MAX_POLICY_INPUT_LENGTH + 1));
  assert(
    "10 over max length rejected",
    !result.valid && result.code === "REVIEW_INPUT_TOO_LONG",
  );
}

// 11. NUL 字符拒绝
{
  const result = validatePolicyInput(`第一条${"\u0000"}测试`);
  assert(
    "11 NUL rejected",
    !result.valid &&
      result.code === "REVIEW_INPUT_INVALID_CONTROL_CHARACTER",
  );
}

// 12. 少量制表符通过
{
  const tabbed = `${VALID_ZH_POLICY}\t附：说明`;
  const result = validatePolicyInput(tabbed);
  assert("12 tabs allowed", result.valid === true);
}

// 13. 异常控制字符拒绝
{
  const result = validatePolicyInput(`第一条${"\u0001"}内容${repeat("测", MIN_POLICY_INPUT_LENGTH)}`);
  assert(
    "13 invalid control char rejected",
    !result.valid &&
      (result.code === "REVIEW_INPUT_INVALID_CONTROL_CHARACTER" ||
        result.code === "REVIEW_INPUT_BINARY_CONTENT"),
  );
}

// 14. 疑似二进制文本拒绝
{
  const binaryLike = repeat("\u0001", 120);
  const result = validatePolicyInput(binaryLike);
  assert(
    "14 binary-like rejected",
    !result.valid && result.code === "REVIEW_INPUT_BINARY_CONTENT",
  );
}

// 15. 只有条款编号无实质内容拒绝
{
  const clauseOnly = Array.from({ length: 18 }, (_, index) => {
    const labels = [
      "一",
      "二",
      "三",
      "四",
      "五",
      "六",
      "七",
      "八",
      "九",
      "十",
      "十一",
      "十二",
      "十三",
      "十四",
      "十五",
      "十六",
      "十七",
      "十八",
    ];
    return `第${labels[index]}条`;
  }).join("\n");
  const result = validatePolicyInput(clauseOnly);
  assert(
    "15 clause-only rejected",
    !result.valid && result.code === "REVIEW_INPUT_INSUFFICIENT_CONTENT",
    result.valid ? "" : result.code,
  );
}

// 16. TXT 提取文本可以通过
{
  const txtExtracted = normalizePolicyInput(
    "\uFEFF第一条  支持先进制造业发展，落实公平竞争审查制度要求。\r\n\r\n第二条  支持对象应依法平等对待，不得设置歧视性条件。\r\n\r\n第三条  本措施自发布之日起施行，由相关部门负责解释。\r\n",
  );
  const result = validatePolicyInput(txtExtracted);
  assert("16 TXT-like extracted text passes", result.valid === true);
}

// 17. DOCX 提取文本可以通过
{
  const docxExtracted = normalizePolicyInput(
    "关于促进公平竞争的实施意见\n\n一、总体要求\n\n落实公平竞争审查制度，防止出台排除、限制竞争的政策措施。\n\n二、审查范围\n\n行政机关起草的涉及经营者经济活动的规范性文件，应当进行审查。",
  );
  const result = validatePolicyInput(docxExtracted);
  assert("17 DOCX-like extracted text passes", result.valid === true);
}

// 18. PDF 提取文本可以通过
{
  const pdfExtracted = normalizePolicyInput(
    "— 1 —\n\n某市促进产业发展若干措施\n\n第一条  为优化营商环境，制定本措施。\n\n第二条  本措施适用于本市行政区域内相关扶持工作。\n",
  );
  const result = validatePolicyInput(pdfExtracted);
  assert("18 PDF-like extracted text passes", result.valid === true);
}

// 19. 校验失败时不创建任务
{
  const gate = simulateReviewPipeline("");
  assert(
    "19 invalid input does not create task",
    !gate.createTaskCalled,
  );
}

// 20. 校验失败时不调用模型
{
  const gate = simulateReviewPipeline("过短");
  assert(
    "20 invalid input does not call model",
    !gate.modelCalled,
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
