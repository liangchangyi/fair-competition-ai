import type { Metadata } from "next";
import { KnowledgeSearchWorkspace } from "@/components/knowledge/search/knowledge-search-workspace";
import { getKnowledgeSearchFilterOptions } from "@/lib/knowledge/semantic-search";

export const metadata: Metadata = {
  title: "法律知识语义检索｜公平竞争审查AI",
  description: "根据问题含义检索知识库中的相关规范条文",
};

export const dynamic = "force-dynamic";

export default async function KnowledgeSearchPage() {
  const filterOptions = await getKnowledgeSearchFilterOptions();

  return <KnowledgeSearchWorkspace filterOptions={filterOptions} />;
}
