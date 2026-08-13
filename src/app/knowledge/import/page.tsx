import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KnowledgeAdminAccessPanel } from "@/components/knowledge/knowledge-admin-access-panel";
import { KnowledgeImportWorkspace } from "@/components/knowledge/import/knowledge-import-workspace";
import { getKnowledgeImportPermission } from "@/lib/auth/roles";
import { getDocumentChunkCounts } from "@/lib/knowledge/chunk-counts";
import { getKnowledgeData } from "@/lib/knowledge/queries";

export const metadata: Metadata = {
  title: "导入法律知识文件｜公平竞争审查AI",
  description: "本地解析并预览Markdown或TXT法律文本切片",
};

export const dynamic = "force-dynamic";

export default async function KnowledgeImportPage() {
  const permission = await getKnowledgeImportPermission();

  if (permission.status === "unauthenticated") {
    redirect("/login");
  }

  if (
    permission.status === "check_unavailable" ||
    permission.status === "auth_session_error"
  ) {
    return (
      <KnowledgeAdminAccessPanel
        mode="unavailable"
        reloadHref="/knowledge/import"
        message={permission.message}
      />
    );
  }

  if (!permission.canImport) {
    return <KnowledgeAdminAccessPanel mode="forbidden" />;
  }

  const [{ documents, errors }, chunkCountsResult] = await Promise.all([
    getKnowledgeData(),
    getDocumentChunkCounts(),
  ]);

  return (
    <KnowledgeImportWorkspace
      documents={documents}
      documentsError={errors.documents ?? null}
      canImport
      initialChunkCounts={
        chunkCountsResult.ok ? chunkCountsResult.countsByDocumentId : {}
      }
      chunkCountsAvailable={chunkCountsResult.ok}
      chunkCountsError={
        chunkCountsResult.ok ? null : chunkCountsResult.message
      }
    />
  );
}
