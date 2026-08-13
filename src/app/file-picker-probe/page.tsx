import type { Metadata } from "next";
import { PolicyFileUploadPanel } from "@/components/review/policy-file-upload-panel";

export const metadata: Metadata = {
  title: "文件选择诊断｜公平竞争审查AI",
  robots: { index: false, follow: false },
};

/**
 * 临时公开诊断页：与 /review 使用同一 PolicyFileUploadPanel。
 * 用于无登录态检查 DOM / 点击命中。验证完成后可删除本路由。
 */
export default function FilePickerProbePage() {
  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <h1 className="font-serif text-xl font-semibold text-accent">
        政策文件选择诊断
      </h1>
      <p className="mt-2 text-sm text-muted">
        本页渲染与政策审查页相同的上传组件，仅用于验证点击与DOM。
      </p>
      <div className="mt-6">
        <PolicyFileUploadPanel />
      </div>
    </main>
  );
}
