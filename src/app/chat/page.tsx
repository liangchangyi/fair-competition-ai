import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat/chat-workspace";

export const metadata: Metadata = {
  title: "知识问答｜公平竞争审查AI",
  description:
    "基于知识库规范文本生成可追溯的初步分析，不代替正式法律意见",
};

export default function ChatPage() {
  return <ChatWorkspace />;
}
