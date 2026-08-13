import "server-only";

import { normalizePolicyText } from "@/lib/review/policy-text-hash";

export type PolicyReviewQuery = {
  id: string;
  kind: "core" | "risk_fragment" | "supplement";
  text: string;
};

const RISK_KEYWORDS = [
  "本地",
  "当地",
  "户籍",
  "注册地",
  "新设企业",
  "指定",
  "限定",
  "唯一",
  "优先",
  "排除",
  "采购",
  "招标",
  "补贴",
  "奖励",
  "奖补",
  "税收",
  "收费",
  "土地",
  "融资",
  "贷款",
  "保险",
  "准入",
  "许可",
  "备案",
  "目录",
  "名录",
  "特许经营",
  "国有企业",
  "外地经营者",
  "特定经营者",
] as const;

const CORE_LEGAL_QUERY =
  "公平竞争审查 市场准入和退出 商品要素自由流动 生产经营成本 生产经营行为 财政奖励 补贴 特定经营者 地域性差别待遇 限制竞争";

const MAX_QUERY_LENGTH = 1_000;
const MIN_QUERY_LENGTH = 2;
const MAX_QUERIES = 4;
const FRAGMENT_CONTEXT = 120;

function clampQuery(text: string): string | null {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (trimmed.length < MIN_QUERY_LENGTH) {
    return null;
  }
  if (trimmed.length <= MAX_QUERY_LENGTH) {
    return trimmed;
  }

  const slice = trimmed.slice(0, MAX_QUERY_LENGTH);
  const breakAt = Math.max(
    slice.lastIndexOf("。"),
    slice.lastIndexOf("；"),
    slice.lastIndexOf("，"),
    slice.lastIndexOf(" "),
  );
  const cutAt = breakAt >= Math.floor(MAX_QUERY_LENGTH * 0.5) ? breakAt + 1 : MAX_QUERY_LENGTH;
  return slice.slice(0, cutAt).trim();
}

function extractRiskFragments(policyText: string): string[] {
  const text = normalizePolicyText(policyText);
  const fragments: string[] = [];
  const seen = new Set<string>();

  for (const keyword of RISK_KEYWORDS) {
    let fromIndex = 0;
    while (fromIndex < text.length) {
      const index = text.indexOf(keyword, fromIndex);
      if (index < 0) {
        break;
      }

      const start = Math.max(0, index - FRAGMENT_CONTEXT);
      const end = Math.min(text.length, index + keyword.length + FRAGMENT_CONTEXT);
      let fragment = text.slice(start, end).trim();

      const sentenceStart = fragment.lastIndexOf("。");
      if (sentenceStart > 0 && sentenceStart < fragment.length / 3) {
        fragment = fragment.slice(sentenceStart + 1).trim();
      }

      const clamped = clampQuery(fragment);
      if (clamped && !seen.has(clamped)) {
        seen.add(clamped);
        fragments.push(clamped);
      }

      fromIndex = index + keyword.length;
      if (fragments.length >= 6) {
        return fragments;
      }
    }
  }

  return fragments;
}

function mergeAdjacentFragments(fragments: string[]): string[] {
  if (fragments.length <= 1) {
    return fragments;
  }

  const merged: string[] = [];
  let current = fragments[0];

  for (let i = 1; i < fragments.length; i += 1) {
    const next = fragments[i];
    const candidate = clampQuery(`${current} ${next}`);
    if (candidate && candidate.length <= MAX_QUERY_LENGTH) {
      current = candidate;
    } else {
      merged.push(current);
      current = next;
    }
  }

  merged.push(current);
  return merged;
}

function buildSupplementQueries(policyText: string): string[] {
  const text = normalizePolicyText(policyText);
  const results: string[] = [];

  const opening = clampQuery(text.slice(0, 400));
  if (opening) {
    results.push(opening);
  }

  const midStart = Math.floor(text.length / 3);
  const mid = clampQuery(text.slice(midStart, midStart + 400));
  if (mid && mid !== opening) {
    results.push(mid);
  }

  return results;
}

export function buildPolicyReviewQueries(input: {
  policyName: string;
  issuingAuthority: string;
  policyType: string;
  policyText: string;
}): PolicyReviewQuery[] {
  const queries: PolicyReviewQuery[] = [];

  const core = clampQuery(
    `${CORE_LEGAL_QUERY} ${input.policyType} ${input.policyName}`,
  );
  if (core) {
    queries.push({ id: "q1", kind: "core", text: core });
  }

  const fragments = mergeAdjacentFragments(extractRiskFragments(input.policyText));
  for (const fragment of fragments) {
    if (queries.length >= MAX_QUERIES) {
      break;
    }
    queries.push({
      id: `q${queries.length + 1}`,
      kind: "risk_fragment",
      text: fragment,
    });
  }

  if (queries.length < 2) {
    for (const supplement of buildSupplementQueries(input.policyText)) {
      if (queries.length >= MAX_QUERIES) {
        break;
      }
      queries.push({
        id: `q${queries.length + 1}`,
        kind: "supplement",
        text: supplement,
      });
    }
  }

  return queries.slice(0, MAX_QUERIES);
}
