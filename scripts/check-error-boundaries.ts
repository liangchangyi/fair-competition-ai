/**
 * 全局与关键路由错误边界静态验收。
 * 运行：npm run check:error-boundaries
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(resolve(ROOT, rel), "utf8");
}

function exists(rel: string): boolean {
  return existsSync(resolve(ROOT, rel));
}

let passed = 0;
let failed = 0;

function pass(name: string): void {
  passed += 1;
  console.log(`PASS ${name}`);
}

function fail(name: string, detail?: string): void {
  failed += 1;
  console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
}

function assertNoInternalLeak(source: string, label: string): boolean {
  const leaks = [
    "error.message",
    "error.stack",
    "error.digest",
    "JSON.stringify(error)",
    "String(error)",
  ];
  // allow typeof error.digest for hasDigest boolean only
  const cleaned = source
    .replace(/typeof error\.digest === "string"/g, "")
    .replace(/error\.digest\.length/g, "")
    .replace(/Boolean\(error\?\.digest\)/g, "")
    .replace(/Boolean\(error\.digest\)/g, "");

  for (const leak of leaks) {
    if (cleaned.includes(leak)) {
      fail(label, leak);
      return false;
    }
  }
  return true;
}

function run(): void {
  console.log("check:error-boundaries\n");

  const globalPath = "src/app/global-error.tsx";
  const rootErrorPath = "src/app/error.tsx";
  const notFoundPath = "src/app/not-found.tsx";
  const panelPath = "src/components/errors/page-error-panel.tsx";
  const logPath = "src/lib/errors/page-error-boundary-log.ts";
  const reviewErrorPath = "src/app/review/error.tsx";
  const historyErrorPath = "src/app/history/error.tsx";
  const knowledgeErrorPath = "src/app/knowledge/error.tsx";
  const historyDetailPage = "src/app/history/[taskId]/page.tsx";
  const knowledgePage = "src/app/knowledge/page.tsx";
  const historyDetailPanel =
    "src/components/history/history-detail-error-panel.tsx";
  const packageJson = read("package.json");

  // 1
  if (exists(globalPath)) pass("1. 存在根级global-error.tsx");
  else fail("1. 存在根级global-error.tsx");

  const globalSource = exists(globalPath) ? read(globalPath) : "";
  const rootErrorSource = exists(rootErrorPath) ? read(rootErrorPath) : "";
  const notFoundSource = exists(notFoundPath) ? read(notFoundPath) : "";
  const panelSource = exists(panelPath) ? read(panelPath) : "";
  const logSource = exists(logPath) ? read(logPath) : "";
  const reviewErrorSource = exists(reviewErrorPath)
    ? read(reviewErrorPath)
    : "";
  const historyErrorSource = exists(historyErrorPath)
    ? read(historyErrorPath)
    : "";
  const knowledgeErrorSource = exists(knowledgeErrorPath)
    ? read(knowledgeErrorPath)
    : "";
  const historyDetailSource = exists(historyDetailPage)
    ? read(historyDetailPage)
    : "";
  const knowledgePageSource = exists(knowledgePage)
    ? read(knowledgePage)
    : "";
  const historyPanelSource = exists(historyDetailPanel)
    ? read(historyDetailPanel)
    : "";

  // 2
  if (globalSource.includes('"use client"')) {
    pass("2. global error为Client Component");
  } else {
    fail("2. global error为Client Component");
  }

  // 3
  if (
    globalSource.includes("<html") &&
    globalSource.includes('lang="zh-CN"') &&
    globalSource.includes("<body")
  ) {
    pass("3. 包含完整html/body");
  } else {
    fail("3. 包含完整html/body");
  }

  // 4
  if (
    globalSource.includes("reset()") ||
    (globalSource.includes("onReset={reset}") &&
      panelSource.includes("onClick={onReset}"))
  ) {
    pass("4. global error使用reset()");
  } else {
    fail("4. global error使用reset()");
  }

  // 5–7 internal leaks across boundary files
  const boundarySources = [
    ["5. 不输出error.message", globalSource, rootErrorSource, panelSource],
    ["6. 不输出error.stack", globalSource, rootErrorSource, panelSource],
    ["7. 不输出digest具体值", globalSource, rootErrorSource, logSource],
  ] as const;

  {
    const all = [globalSource, rootErrorSource, panelSource, reviewErrorSource, historyErrorSource, knowledgeErrorSource].join("\n");
    if (assertNoInternalLeak(all, "5-7. 内部错误泄露检查")) {
      pass("5. 不输出error.message");
      pass("6. 不输出error.stack");
      pass("7. 不输出digest具体值");
    }
  }
  void boundarySources;

  // 8
  if (exists(rootErrorPath) || exists(reviewErrorPath)) {
    pass("8. 存在根级或有效路由级error.tsx");
  } else {
    fail("8. 存在根级或有效路由级error.tsx");
  }

  // 9
  if (
    panelSource.includes("重新加载") &&
    (rootErrorSource.includes("onReset={reset}") ||
      rootErrorSource.includes("reset"))
  ) {
    pass("9. 通用错误页有重新加载");
  } else {
    fail("9. 通用错误页有重新加载");
  }

  // 10
  if (
    panelSource.includes("返回首页") &&
    (panelSource.includes('href={homeHref}') || panelSource.includes('href="/"'))
  ) {
    pass("10. 通用错误页有返回首页");
  } else {
    fail("10. 通用错误页有返回首页");
  }

  // 11
  if (exists(notFoundPath)) pass("11. 存在not-found.tsx");
  else fail("11. 存在not-found.tsx");

  // 12
  {
    const notFoundMsg = "未找到该页面或记录";
    const runtimeMsg = "页面暂时无法加载，请稍后重试";
    const serviceMsg = "系统暂时无法显示该页面";
    if (
      notFoundSource.includes(notFoundMsg) &&
      rootErrorSource.includes(runtimeMsg) &&
      !notFoundSource.includes(runtimeMsg) &&
      !notFoundSource.includes(serviceMsg) &&
      !notFoundSource.includes("暂时不可用")
    ) {
      pass("12. 404文案与503文案不同");
    } else {
      fail("12. 404文案与503文案不同");
    }
  }

  // 13
  if (
    !notFoundSource.includes("重新登录") &&
    !notFoundSource.includes("/login")
  ) {
    pass("13. 404不显示重新登录");
  } else {
    fail("13. 404不显示重新登录");
  }

  // 14
  {
    const allBoundary = [
      globalSource,
      rootErrorSource,
      reviewErrorSource,
      historyErrorSource,
      knowledgeErrorSource,
      notFoundSource,
      panelSource,
    ].join("\n");
    if (
      !allBoundary.includes("signOut") &&
      !allBoundary.includes("clearCookie") &&
      !allBoundary.includes("cookies().delete") &&
      !allBoundary.includes("document.cookie")
    ) {
      pass("14. 错误页不自动清Cookie");
    } else {
      fail("14. 错误页不自动清Cookie");
    }
  }

  // 15
  {
    const allBoundary = [
      globalSource,
      rootErrorSource,
      reviewErrorSource,
      historyErrorSource,
      knowledgeErrorSource,
      notFoundSource,
      panelSource,
    ].join("\n");
    if (
      !allBoundary.includes('redirect("/login")') &&
      !allBoundary.includes("router.push(\"/login\")") &&
      !allBoundary.includes('href="/login"')
    ) {
      pass("15. 错误页不自动跳转登录");
    } else {
      fail("15. 错误页不自动跳转登录");
    }
  }

  // 16–18 review error isolation
  if (
    !reviewErrorSource.includes("startPolicyReview") &&
    !reviewErrorSource.includes("createReview") &&
    !reviewErrorSource.includes("/api/review/analyze")
  ) {
    pass("16. /review异常不创建任务");
  } else {
    fail("16. /review异常不创建任务");
  }

  if (
    !reviewErrorSource.includes("deepseek") &&
    !reviewErrorSource.includes("generatePolicyReview") &&
    !reviewErrorSource.includes("getDeepSeekConfig")
  ) {
    pass("17. /review异常不调用DeepSeek");
  } else {
    fail("17. /review异常不调用DeepSeek");
  }

  if (
    !reviewErrorSource.includes("embedText") &&
    !reviewErrorSource.includes("embedTexts") &&
    !reviewErrorSource.includes("embedding")
  ) {
    pass("18. /review异常不调用Embedding");
  } else {
    fail("18. /review异常不调用Embedding");
  }

  // 19
  if (
    historyDetailSource.includes("HistoryDetailErrorPanel") &&
    historyDetailSource.includes('detail.status === "error"') &&
    historyPanelSource.includes("重新加载")
  ) {
    pass("19. /history数据错误仍由局部面板处理");
  } else {
    fail("19. /history数据错误仍由局部面板处理");
  }

  // 20
  if (
    historyDetailSource.includes('detail.status === "not_found"') &&
    historyDetailSource.includes("未找到该审查记录")
  ) {
    pass("20. /history/[taskId]真正无记录仍使用not found");
  } else {
    fail("20. /history/[taskId]真正无记录仍使用not found");
  }

  // 21
  if (
    knowledgePageSource.includes("KnowledgeAdminAccessPanel") &&
    knowledgePageSource.includes('mode="unavailable"') &&
    knowledgePageSource.includes('mode="forbidden"') &&
    !knowledgePageSource.includes("notFound(")
  ) {
    pass("21. /knowledge管理员检查失败不变成404");
  } else {
    fail("21. /knowledge管理员检查失败不变成404");
  }

  // 22
  if (
    !panelSource.includes("window.location.reload") &&
    !globalSource.includes("window.location.reload") &&
    !rootErrorSource.includes("window.location.reload") &&
    panelSource.includes("onClick={onReset}")
  ) {
    pass("22. reset只重渲染当前路由段");
  } else {
    fail("22. reset只重渲染当前路由段");
  }

  // 23
  if (panelSource.includes("<h1") && panelSource.includes("role=\"alert\"")) {
    pass("23. 错误面板具备可访问标题");
  } else {
    fail("23. 错误面板具备可访问标题");
  }

  // 24
  if (
    panelSource.includes("role=\"alert\"") &&
    panelSource.includes("<h1") &&
    panelSource.includes("<p")
  ) {
    pass("24. 不仅依靠颜色");
  } else {
    fail("24. 不仅依靠颜色");
  }

  // 25
  if (
    logSource.includes("operation=page-error-boundary") &&
    !logSource.includes("taskId") &&
    !logSource.includes("fileId") &&
    !logSource.includes("userId") &&
    !logSource.includes("email") &&
    !logSource.includes("message") &&
    !logSource.includes("stack")
  ) {
    pass("25. 不记录taskId、fileId或用户信息");
  } else {
    fail("25. 不记录taskId、fileId或用户信息");
  }

  // 26
  if (
    !packageJson.includes("@sentry") &&
    !packageJson.includes("bugsnag") &&
    !packageJson.includes("@emotion") &&
    !panelSource.includes("from \"@mui") &&
    !panelSource.includes("from \"antd")
  ) {
    pass("26. 不引入新UI依赖");
  } else {
    fail("26. 不引入新UI依赖");
  }

  // route messages
  if (
    reviewErrorSource.includes("审查工作区暂时无法加载，请稍后重试。") &&
    historyErrorSource.includes("历史记录页面暂时无法加载，请稍后重试。") &&
    knowledgeErrorSource.includes("知识库页面暂时无法加载，请稍后重试。")
  ) {
    pass("结构. 关键路由文案就绪");
  } else {
    fail("结构. 关键路由文案就绪");
  }

  if (packageJson.includes("check:error-boundaries")) {
    pass("结构. package.json脚本已登记");
  } else {
    fail("结构. package.json脚本已登记");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

run();
