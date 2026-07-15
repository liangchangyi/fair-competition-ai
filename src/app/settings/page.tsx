import type { Metadata } from "next";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";

export const metadata: Metadata = {
  title: "系统设置｜公平竞争审查AI",
  description: "管理模型、知识库和系统参数",
};

export default function SettingsPage() {
  return <SettingsWorkspace />;
}
