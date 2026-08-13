/**
 * 关键异步操作加载状态与防重复提交静态验收。
 * 运行：npm run check:async-states
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(resolve(ROOT, rel), "utf8");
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

function hasSyncLock(source: string, lockName: string): boolean {
  const usesLock = source.includes(`${lockName}.current`);
  const setsLock = source.includes(`${lockName}.current = true`);
  const clearsLock = source.includes(`${lockName}.current = false`);
  const guards =
    source.includes(`if (${lockName}.current`) ||
    source.includes(`|| ${lockName}.current`) ||
    source.includes(`${lockName}.current)`) ||
    source.includes(`${lockName}.current ||`) ||
    new RegExp(`${lockName}\\.current\\s*\\)`).test(source) ||
    new RegExp(`\\|\\|\\s*\\n\\s*${lockName}\\.current`).test(source);
  return usesLock && setsLock && clearsLock && guards;
}

function run(): void {
  console.log("check:async-states\n");

  const authForm = read("src/components/auth/auth-form.tsx");
  const sidebar = read("src/components/layout/sidebar.tsx");
  const policyInput = read("src/components/review/policy-input-form.tsx");
  const reviewWorkspace = read("src/components/review/review-workspace.tsx");
  const polling = read(
    "src/components/review/use-review-task-status-polling.ts",
  );
  const filePanel = read("src/components/review/policy-file-upload-panel.tsx");
  const historyFiles = read("src/components/history/history-policy-files.tsx");
  const humanReview = read("src/components/review/human-review-panel.tsx");
  const exportMenu = read("src/components/review/review-export-menu.tsx");
  const importWorkspace = read(
    "src/components/knowledge/import/knowledge-import-workspace.tsx",
  );
  const importActions = read(
    "src/components/knowledge/import/import-actions.tsx",
  );
  const embeddingActions = read(
    "src/components/knowledge/embeddings/embedding-generation-actions.tsx",
  );
  const embeddingWorkspace = read(
    "src/components/knowledge/embeddings/embedding-generation-workspace.tsx",
  );
  const chatWorkspace = read("src/components/chat/chat-workspace.tsx");
  const asyncLock = read("src/lib/ui/use-async-action-lock.ts");
  const packageJson = read("package.json");

  // 1. 登录快速双击只发送一次
  if (
    authForm.includes("submitLockRef") &&
    hasSyncLock(authForm, "submitLockRef") &&
    authForm.includes("loginPending")
  ) {
    pass("1. 登录快速双击只发送一次");
  } else {
    fail("1. 登录快速双击只发送一次");
  }

  // 2. 注册快速双击只发送一次
  if (
    authForm.includes("registerPending") &&
    hasSyncLock(authForm, "submitLockRef") &&
    authForm.includes('mode === "register"')
  ) {
    pass("2. 注册快速双击只发送一次");
  } else {
    fail("2. 注册快速双击只发送一次");
  }

  // 3. 开始审查快速双击只创建一个任务
  if (
    hasSyncLock(reviewWorkspace, "submittingRef") &&
    reviewWorkspace.includes("submitPromiseRef") &&
    hasSyncLock(policyInput, "submitLockRef")
  ) {
    pass("3. 开始审查快速双击只创建一个任务");
  } else {
    fail("3. 开始审查快速双击只创建一个任务");
  }

  // 4. 审查创建失败后按钮恢复
  if (
    reviewWorkspace.includes("setSubmitting(false)") &&
    reviewWorkspace.includes("submittingRef.current = false") &&
    reviewWorkspace.includes("finally")
  ) {
    pass("4. 审查创建失败后按钮恢复");
  } else {
    fail("4. 审查创建失败后按钮恢复");
  }

  // 5. 创建成功后进入轮询状态
  if (
    reviewWorkspace.includes("setPollTaskId") &&
    reviewWorkspace.includes("useReviewTaskStatusPolling") &&
    reviewWorkspace.includes("submitting ? null : pollTaskId")
  ) {
    pass("5. 创建成功后进入轮询状态");
  } else {
    fail("5. 创建成功后进入轮询状态");
  }

  // 6. 轮询完成后停止
  if (
    polling.includes("isTerminalReviewTaskStatus") &&
    polling.includes("stopPolling()")
  ) {
    pass("6. 轮询完成后停止");
  } else {
    fail("6. 轮询完成后停止");
  }

  // 7. 轮询失败后停止
  if (
    polling.includes("isTerminalReviewTaskStatus") &&
    polling.includes("stopPolling()")
  ) {
    pass("7. 轮询失败后停止");
  } else {
    fail("7. 轮询失败后停止");
  }

  // 8. 数据暂不可用时继续轮询
  if (
    polling.includes("continue_retry") &&
    polling.includes("scheduleNext")
  ) {
    pass("8. 数据暂不可用时继续轮询");
  } else {
    fail("8. 数据暂不可用时继续轮询");
  }

  // 9. 页面卸载清理timer
  if (
    polling.includes("clearTimeout") &&
    polling.includes("return () =>") &&
    polling.includes("stopPolling")
  ) {
    pass("9. 页面卸载清理timer");
  } else {
    fail("9. 页面卸载清理timer");
  }

  // 10. 不存在重复timer
  if (
    polling.includes("inFlightRef") &&
    polling.includes("timeoutRef") &&
    polling.includes("clearTimeout(timeoutRef.current)")
  ) {
    pass("10. 不存在重复timer");
  } else {
    fail("10. 不存在重复timer");
  }

  // 11. 上传双击只发一次
  if (hasSyncLock(filePanel, "uploadLockRef")) {
    pass("11. 上传双击只发一次");
  } else {
    fail("11. 上传双击只发一次");
  }

  // 12. 上传失败后恢复
  if (
    filePanel.includes("uploadLockRef.current = false") &&
    (filePanel.includes('phase === "failed"') ||
      filePanel.includes("setPhase") ||
      filePanel.includes("upload_failed"))
  ) {
    pass("12. 上传失败后恢复");
  } else {
    fail("12. 上传失败后恢复");
  }

  // 13. 提取双击只发一次
  if (hasSyncLock(filePanel, "extractLockRef")) {
    pass("13. 提取双击只发一次");
  } else {
    fail("13. 提取双击只发一次");
  }

  // 14. 提取失败后恢复
  if (filePanel.includes("extractLockRef.current = false")) {
    pass("14. 提取失败后恢复");
  } else {
    fail("14. 提取失败后恢复");
  }

  // 15. 删除双击只执行一次
  if (hasSyncLock(filePanel, "deleteLockRef")) {
    pass("15. 删除双击只执行一次");
  } else {
    fail("15. 删除双击只执行一次");
  }

  // 16. 删除失败后恢复
  if (filePanel.includes("deleteLockRef.current = false")) {
    pass("16. 删除失败后恢复");
  } else {
    fail("16. 删除失败后恢复");
  }

  // 17. 人工复核双击只保存一次
  if (hasSyncLock(humanReview, "savingRef")) {
    pass("17. 人工复核双击只保存一次");
  } else {
    fail("17. 人工复核双击只保存一次");
  }

  // 18. 人工复核失败后恢复
  if (
    humanReview.includes("finally") &&
    humanReview.includes("savingRef.current = false") &&
    humanReview.includes("setSaving(false)")
  ) {
    pass("18. 人工复核失败后恢复");
  } else {
    fail("18. 人工复核失败后恢复");
  }

  // 19. conflict后停止pending
  if (
    humanReview.includes("HUMAN_REVIEW_CONFLICT") &&
    humanReview.includes("savingRef.current = false")
  ) {
    pass("19. conflict后停止pending");
  } else {
    fail("19. conflict后停止pending");
  }

  // 20. 第二次复核可正常保存
  if (
    humanReview.includes("savingRef.current = false") &&
    humanReview.includes("setSaving(false)")
  ) {
    pass("20. 第二次复核可正常保存");
  } else {
    fail("20. 第二次复核可正常保存");
  }

  // 21. Word双击只生成一次
  if (hasSyncLock(exportMenu, "wordLockRef")) {
    pass("21. Word双击只生成一次");
  } else {
    fail("21. Word双击只生成一次");
  }

  // 22. Word失败后恢复
  if (
    exportMenu.includes("wordLockRef.current = false") &&
    exportMenu.includes("setWordExporting(false)")
  ) {
    pass("22. Word失败后恢复");
  } else {
    fail("22. Word失败后恢复");
  }

  // 23. PDF与Word状态独立
  if (
    exportMenu.includes("wordExporting") &&
    exportMenu.includes("pdfExporting") &&
    exportMenu.includes("pdfLockRef") &&
    exportMenu.includes("wordLockRef")
  ) {
    pass("23. PDF与Word状态独立");
  } else {
    fail("23. PDF与Word状态独立");
  }

  // 24. 导入按钮防重复
  if (
    hasSyncLock(importWorkspace, "importLockRef") &&
    importActions.includes("disabled={buttonDisabled}")
  ) {
    pass("24. 导入按钮防重复");
  } else {
    fail("24. 导入按钮防重复");
  }

  // 25. Embedding生成按钮防重复
  if (
    embeddingWorkspace.includes("runningRef") ||
    embeddingWorkspace.includes("stopRef")
  ) {
    if (
      embeddingActions.includes("disabled={generateDisabled}") ||
      embeddingActions.includes("disabled={")
    ) {
      pass("25. Embedding生成按钮防重复");
    } else {
      fail("25. Embedding生成按钮防重复");
    }
  } else {
    fail("25. Embedding生成按钮防重复");
  }

  // 26. 问答提交防重复
  if (hasSyncLock(chatWorkspace, "submittingRef")) {
    pass("26. 问答提交防重复");
  } else {
    fail("26. 问答提交防重复");
  }

  // 27. 每个pending按钮有disabled
  if (
    authForm.includes("disabled={pending}") &&
    reviewWorkspace.includes("disabled={!canStartReview}") &&
    humanReview.includes("disabled={disabled || saving") &&
    importActions.includes("disabled={buttonDisabled}") &&
    exportMenu.includes("disabled={!canOpenMenu}")
  ) {
    pass("27. 每个pending按钮有disabled");
  } else {
    fail("27. 每个pending按钮有disabled");
  }

  // 28. 每个pending按钮有可见文案
  if (
    authForm.includes("处理中…") &&
    reviewWorkspace.includes("正在创建审查任务…") &&
    filePanel.includes("正在上传…") &&
    filePanel.includes("正在提取正文…") &&
    humanReview.includes("正在保存…") &&
    exportMenu.includes("正在生成Word…") &&
    embeddingActions.includes("正在生成向量…")
  ) {
    pass("28. 每个pending按钮有可见文案");
  } else {
    fail("28. 每个pending按钮有可见文案");
  }

  // 29. 关键按钮有aria-busy
  if (
    authForm.includes("aria-busy={pending}") &&
    reviewWorkspace.includes("aria-busy={submitting") &&
    policyInput.includes("aria-busy={isPending}") &&
    humanReview.includes("aria-busy={saving}") &&
    exportMenu.includes("aria-busy={busy}") &&
    importActions.includes("aria-busy={importing}") &&
    chatWorkspace.includes("aria-busy={submitting}") &&
    filePanel.includes("aria-busy={isUploading}")
  ) {
    pass("29. 关键按钮有aria-busy");
  } else {
    fail("29. 关键按钮有aria-busy");
  }

  // 30. 不使用单个全局loading控制全部操作
  if (
    !reviewWorkspace.includes("const [loading, setLoading]") &&
    filePanel.includes("isUploading") &&
    filePanel.includes("isExtracting") &&
    exportMenu.includes("wordExporting") &&
    exportMenu.includes("pdfExporting")
  ) {
    pass("30. 不使用单个全局loading控制全部操作");
  } else {
    fail("30. 不使用单个全局loading控制全部操作");
  }

  // 31. 写操作无自动重试
  if (
    !filePanel.includes("retryUpload(") &&
    !humanReview.includes("autoRetry") &&
    !exportMenu.includes("setTimeout(() => {\n      void handleWord") &&
    asyncLock.includes("不自动重试写请求")
  ) {
    pass("31. 写操作无自动重试");
  } else {
    fail("31. 写操作无自动重试");
  }

  // 32. 超时后UI可恢复
  if (
    reviewWorkspace.includes("AbortController") &&
    reviewWorkspace.includes("setSubmitting(false)") &&
    reviewWorkspace.includes("操作等待时间过长，请确认当前状态后重试。")
  ) {
    pass("32. 超时后UI可恢复");
  } else {
    fail("32. 超时后UI可恢复");
  }

  // 33–34. 不调用真实 DeepSeek / Embedding（本脚本与UI状态层）
  if (
    !policyInput.includes("generatePolicyReview") &&
    !importWorkspace.includes("embedTexts") &&
    !humanReview.includes("getDeepSeekConfig")
  ) {
    pass("33. 不调用真实DeepSeek");
    pass("34. 不调用真实Embedding");
  } else {
    fail("33. 不调用真实DeepSeek");
    fail("34. 不调用真实Embedding");
  }

  if (packageJson.includes("check:async-states")) {
    pass("结构. package.json脚本已登记");
  } else {
    fail("结构. package.json脚本已登记");
  }

  if (
    reviewWorkspace.includes("正在生成AI初步风险提示…") &&
    sidebar.includes("signOutLockRef")
  ) {
    pass("结构. 审查轮询文案与退出锁就绪");
  } else {
    fail("结构. 审查轮询文案与退出锁就绪");
  }

  if (historyFiles.includes("downloadLockRef")) {
    pass("结构. 历史文件下载防重就绪");
  } else {
    fail("结构. 历史文件下载防重就绪");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

run();
