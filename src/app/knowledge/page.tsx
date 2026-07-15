import type { Metadata } from "next";
import { KnowledgeWorkspace } from "@/components/knowledge/knowledge-workspace";

export const metadata: Metadata = {
  title: "知识库管理｜公平竞争审查AI",
  description: "管理规范文件、官方案例和审查规则",
};

export default function KnowledgePage() {
  return <KnowledgeWorkspace />;
}
