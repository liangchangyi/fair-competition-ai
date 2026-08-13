import type { DocumentValidityStatus } from "@/types/database";
import { formatArticleNumber } from "@/lib/legal/format-legal-reference";

const VALIDITY_LABEL: Record<DocumentValidityStatus, string> = {
  effective: "现行有效",
  repealed: "已废止",
  pending_verification: "待核验",
  historical: "历史资料",
};

export function getValidityStatusLabel(status: string | null): string {
  if (!status) {
    return "待核实";
  }
  return VALIDITY_LABEL[status as DocumentValidityStatus] ?? status;
}

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

export function isSafeExternalUrl(value: string | null | undefined): boolean {
  if (!value) {
    return false;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes("javascript:") || lower.includes("data:")) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return ALLOWED_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function formatKnowledgeCitation(result: {
  documentTitle: string;
  articleNumber: string | null;
  sectionTitle: string | null;
  issuingAuthority: string | null;
  validityStatusLabel: string;
  sourceUrl: string | null;
}): string {
  const location =
    formatArticleNumber(result.articleNumber) ??
    result.sectionTitle ??
    "相关章节";

  const parts = [
    `《${result.documentTitle}》${location}`,
    result.issuingAuthority ?? "发文机关待核实",
    result.validityStatusLabel,
  ];

  if (result.sourceUrl && isSafeExternalUrl(result.sourceUrl)) {
    parts.push(result.sourceUrl);
  }

  return parts.join("，");
}

export function formatSimilarityPercent(similarity: number): string {
  const percent = Math.max(0, Math.min(100, similarity * 100));
  return `${percent.toFixed(1)}%`;
}
