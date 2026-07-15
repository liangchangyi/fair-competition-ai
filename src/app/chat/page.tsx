import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat/chat-workspace";

export const metadata: Metadata = {
  title: "知识问答｜公平竞争审查AI",
  description:
    "基于现行规范、官方案例和审查规则回答公平竞争审查问题",
};

export default function ChatPage() {
  return <ChatWorkspace />;
}
