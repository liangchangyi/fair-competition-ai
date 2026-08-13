import type { KnowledgeSearchResult } from "@/types/knowledge-search";
import { KnowledgeSearchResultCard } from "./knowledge-search-result-card";

type KnowledgeSearchResultsProps = {
  results: KnowledgeSearchResult[];
};

export function KnowledgeSearchResults({ results }: KnowledgeSearchResultsProps) {
  return (
    <div className="space-y-4">
      {results.map((result, index) => (
        <KnowledgeSearchResultCard
          key={result.chunkId}
          rank={index + 1}
          result={result}
        />
      ))}
    </div>
  );
}
