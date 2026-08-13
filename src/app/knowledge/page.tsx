import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KnowledgeAdminAccessPanel } from "@/components/knowledge/knowledge-admin-access-panel";
import { KnowledgeWorkspace } from "@/components/knowledge/knowledge-workspace";
import { checkCurrentUserKnowledgeAdmin } from "@/lib/auth/roles";
import { getKnowledgeData } from "@/lib/knowledge/queries";

export const metadata: Metadata = {
  title: "知识库管理｜公平竞争审查AI",
  description: "管理规范文件、官方案例和审查规则",
};

export const dynamic = "force-dynamic";

export default async function KnowledgePage() {
  const adminCheck = await checkCurrentUserKnowledgeAdmin();

  if (!adminCheck.ok) {
    if (adminCheck.code === "UNAUTHENTICATED") {
      redirect("/login");
    }
    return (
      <KnowledgeAdminAccessPanel
        mode="unavailable"
        reloadHref="/knowledge"
        message={adminCheck.message}
      />
    );
  }

  if (!adminCheck.isAdmin) {
    return <KnowledgeAdminAccessPanel mode="forbidden" />;
  }

  const { documents, cases, rules, errors } = await getKnowledgeData();

  return (
    <KnowledgeWorkspace
      documents={documents}
      cases={cases}
      rules={rules}
      errors={errors}
    />
  );
}
