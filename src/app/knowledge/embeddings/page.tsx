import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KnowledgeAdminAccessPanel } from "@/components/knowledge/knowledge-admin-access-panel";
import { EmbeddingGenerationWorkspace } from "@/components/knowledge/embeddings/embedding-generation-workspace";
import { checkCurrentUserKnowledgeAdmin } from "@/lib/auth/roles";
import { getEmbeddingGenerationStats } from "@/lib/knowledge/embedding-stats";
import { KNOWLEDGE_EMBEDDING_STATS_UNAVAILABLE_MESSAGE } from "@/lib/knowledge/knowledge-management-query-names";

export const metadata: Metadata = {
  title: "知识库向量生成｜公平竞争审查AI",
  description: "为已导入的法律文本切片生成1024维语义向量",
};

export const dynamic = "force-dynamic";

export default async function KnowledgeEmbeddingsPage() {
  const adminCheck = await checkCurrentUserKnowledgeAdmin();

  if (!adminCheck.ok) {
    if (adminCheck.code === "UNAUTHENTICATED") {
      redirect("/login");
    }
    return (
      <KnowledgeAdminAccessPanel
        mode="unavailable"
        reloadHref="/knowledge/embeddings"
        message={adminCheck.message}
      />
    );
  }

  if (!adminCheck.isAdmin) {
    return <KnowledgeAdminAccessPanel mode="forbidden" />;
  }

  const statsResult = await getEmbeddingGenerationStats();

  return (
    <EmbeddingGenerationWorkspace
      initialStats={statsResult.ok ? statsResult.stats : null}
      statsError={
        statsResult.ok ? null : KNOWLEDGE_EMBEDDING_STATS_UNAVAILABLE_MESSAGE
      }
    />
  );
}
