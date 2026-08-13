import "server-only";

import type { KnowledgeSearchResult } from "@/types/knowledge-search";
import type { RetrievalHitPath } from "@/lib/knowledge/retrieval-query-normalizer";

export {
  probeKnowledgeBaseRegionDocuments,
  type RegionDocumentProbeResult,
} from "@/lib/knowledge/region-document-probe";

export type MergedRetrievalCandidate = KnowledgeSearchResult & {
  hitPaths: RetrievalHitPath[];
  bestSimilarity: number;
};

export const RETRIEVAL_HIT_LABELS: Record<RetrievalHitPath, string> = {
  core_legal: "核心规则命中",
  original_question: "原始问题命中",
  local_supplement: "地方补充命中",
};

export function formatRetrievalHitLabels(hitPaths: RetrievalHitPath[]): string[] {
  if (hitPaths.length === 0) {
    return [];
  }

  if (hitPaths.length > 1) {
    return [
      "多路命中",
      ...hitPaths.map((path) => RETRIEVAL_HIT_LABELS[path]),
    ];
  }

  return [RETRIEVAL_HIT_LABELS[hitPaths[0]]];
}

function mergeHitPaths(
  current: RetrievalHitPath[],
  incoming: RetrievalHitPath,
): RetrievalHitPath[] {
  if (current.includes(incoming)) {
    return current;
  }
  return [...current, incoming];
}

export function mergeRetrievalResults(
  batches: Array<{
    path: RetrievalHitPath;
    results: KnowledgeSearchResult[];
  }>,
): MergedRetrievalCandidate[] {
  const byChunkId = new Map<string, MergedRetrievalCandidate>();

  for (const batch of batches) {
    for (const result of batch.results) {
      const existing = byChunkId.get(result.chunkId);
      if (!existing) {
        byChunkId.set(result.chunkId, {
          ...result,
          hitPaths: [batch.path],
          bestSimilarity: result.similarity,
        });
        continue;
      }

      const bestSimilarity = Math.max(existing.bestSimilarity, result.similarity);
      const preferred = result.similarity >= existing.bestSimilarity ? result : existing;

      byChunkId.set(result.chunkId, {
        ...preferred,
        hitPaths: mergeHitPaths(existing.hitPaths, batch.path),
        bestSimilarity,
        similarity: bestSimilarity,
      });
    }
  }

  return [...byChunkId.values()];
}

function getAuthorityTier(result: KnowledgeSearchResult): number {
  const authority = `${result.issuingAuthority ?? ""}${result.documentTitle}`;
  const docType = result.documentType ?? "";

  const isLocal =
    /(?:省|市|区|县|自治区|特别行政区).{0,6}(?:人民政府|人大|政府)/.test(
      authority,
    ) ||
    /(?:省|市|区|县)/.test(authority.slice(0, 6));

  const isNationalCore =
    /国务院|全国人民代表大会|全国人大常委会|国家市场监督管理|国家发展改革/.test(
      authority,
    ) ||
    (/法律|行政法规|条例/.test(docType) && !isLocal);

  if (isNationalCore) {
    return 3;
  }

  if (isLocal) {
    return 1;
  }

  if (/办法|标准|规则|指南|细则/.test(`${docType}${result.documentTitle}`)) {
    return 2;
  }

  return 2;
}

function getValidityScore(status: string | null): number {
  switch (status) {
    case "effective":
      return 3;
    case "pending_verification":
      return 2;
    case "historical":
      return 1;
    default:
      return 1;
  }
}

function compareCandidates(
  left: MergedRetrievalCandidate,
  right: MergedRetrievalCandidate,
): number {
  const leftCore = left.hitPaths.includes("core_legal") ? 1 : 0;
  const rightCore = right.hitPaths.includes("core_legal") ? 1 : 0;
  if (leftCore !== rightCore) {
    return rightCore - leftCore;
  }

  const authorityDiff = getAuthorityTier(right) - getAuthorityTier(left);
  if (authorityDiff !== 0) {
    return authorityDiff;
  }

  const validityDiff = getValidityScore(right.validityStatus) - getValidityScore(left.validityStatus);
  if (validityDiff !== 0) {
    return validityDiff;
  }

  const similarityDiff = right.bestSimilarity - left.bestSimilarity;
  if (Math.abs(similarityDiff) > 0.0001) {
    return similarityDiff;
  }

  const leftOriginal = left.hitPaths.includes("original_question") ? 1 : 0;
  const rightOriginal = right.hitPaths.includes("original_question") ? 1 : 0;
  if (leftOriginal !== rightOriginal) {
    return rightOriginal - leftOriginal;
  }

  const leftLocal = left.hitPaths.includes("local_supplement") ? 1 : 0;
  const rightLocal = right.hitPaths.includes("local_supplement") ? 1 : 0;
  return rightLocal - leftLocal;
}

function isNationalCoreCandidate(candidate: MergedRetrievalCandidate): boolean {
  return (
    candidate.hitPaths.includes("core_legal") && getAuthorityTier(candidate) >= 3
  );
}

function ensureNationalCoreCoverage(
  ranked: MergedRetrievalCandidate[],
  maxCount: number,
): MergedRetrievalCandidate[] {
  const selected = ranked.slice(0, maxCount);
  if (selected.some(isNationalCoreCandidate)) {
    return selected;
  }

  const replacement = ranked.find(
    (candidate) =>
      isNationalCoreCandidate(candidate) &&
      !selected.some((item) => item.chunkId === candidate.chunkId),
  );

  if (!replacement) {
    return selected;
  }

  let replaceIndex = -1;
  let lowestScore = Number.POSITIVE_INFINITY;

  for (let index = 0; index < selected.length; index += 1) {
    const candidate = selected[index];
    const score =
      (candidate.hitPaths.includes("core_legal") ? 100 : 0) +
      getAuthorityTier(candidate) * 10 +
      candidate.bestSimilarity;

    if (score < lowestScore && !isNationalCoreCandidate(candidate)) {
      lowestScore = score;
      replaceIndex = index;
    }
  }

  if (replaceIndex < 0) {
    return selected;
  }

  const next = [...selected];
  next[replaceIndex] = replacement;
  return next.sort(compareCandidates);
}

export function rankMergedRetrievalResults(
  candidates: MergedRetrievalCandidate[],
  maxCount: number,
): MergedRetrievalCandidate[] {
  const ranked = [...candidates].sort(compareCandidates);
  return ensureNationalCoreCoverage(ranked, maxCount);
}
