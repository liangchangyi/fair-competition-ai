import { PageErrorPanel } from "@/components/errors/page-error-panel";

export default function NotFound() {
  return (
    <PageErrorPanel
      title="未找到该页面或记录"
      message="未找到该页面或记录。"
      homeHref="/"
      homeLabel="返回首页"
      secondaryHref="/history"
      secondaryLabel="返回历史记录"
    />
  );
}
