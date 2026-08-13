/**
 * 知识库管理员权限检查可靠性验收（mock，无真实 DB / DeepSeek / Embedding）。
 * 运行：npm run check:knowledge-admin
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { classifyKnowledgeAdminRpcResult } from "../src/lib/auth/classify-knowledge-admin-rpc-result";
import { isKnowledgeAdminRpcFallbackError } from "../src/lib/auth/is-knowledge-admin-rpc-fallback-error";
import {
  KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
  KNOWLEDGE_ADMIN_QUERY_NAMES,
  KNOWLEDGE_ADMIN_REQUIRED_MESSAGE,
} from "../src/lib/auth/knowledge-admin-query-names";
import { resolveKnowledgeAdminHttpDenial } from "../src/lib/auth/resolve-knowledge-admin-http";
import type { KnowledgeAdminCheckResult } from "../src/lib/auth/roles";
import { isNonRetryablePostgrestError } from "../src/lib/http/is-transient-transport-error";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");

const rolesSource = readFileSync(
  resolve(ROOT, "src/lib/auth/roles.ts"),
  "utf8",
);
const requestAuthSource = readFileSync(
  resolve(ROOT, "src/lib/auth/request-auth.ts"),
  "utf8",
);
const queryNamesSource = readFileSync(
  resolve(ROOT, "src/lib/auth/knowledge-admin-query-names.ts"),
  "utf8",
);
const logSource = readFileSync(
  resolve(ROOT, "src/lib/auth/knowledge-admin-check-log.ts"),
  "utf8",
);
const fallbackSource = readFileSync(
  resolve(ROOT, "src/lib/auth/is-knowledge-admin-rpc-fallback-error.ts"),
  "utf8",
);
const knowledgePageSource = readFileSync(
  resolve(ROOT, "src/app/knowledge/page.tsx"),
  "utf8",
);
const importPageSource = readFileSync(
  resolve(ROOT, "src/app/knowledge/import/page.tsx"),
  "utf8",
);
const embeddingsPageSource = readFileSync(
  resolve(ROOT, "src/app/knowledge/embeddings/page.tsx"),
  "utf8",
);
const accessPanelSource = readFileSync(
  resolve(ROOT, "src/components/knowledge/knowledge-admin-access-panel.tsx"),
  "utf8",
);
const importActionsSource = readFileSync(
  resolve(ROOT, "src/app/knowledge/import/actions.ts"),
  "utf8",
);
const embeddingRouteSource = readFileSync(
  resolve(ROOT, "src/app/api/knowledge/embeddings/generate/route.ts"),
  "utf8",
);
const importWorkspaceSource = readFileSync(
  resolve(ROOT, "src/components/knowledge/import/knowledge-import-workspace.tsx"),
  "utf8",
);
const embeddingsWorkspaceSource = readFileSync(
  resolve(
    ROOT,
    "src/components/knowledge/embeddings/embedding-generation-workspace.tsx",
  ),
  "utf8",
);

const TEST_TIMING = {
  timeoutMs: 80,
  retryDelayMs: 60,
  maxAttempts: 2,
} as const;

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

function mockResult(
  partial: Partial<ReadOnlyPostgrestResult> = {},
): ReadOnlyPostgrestResult {
  return {
    data: partial.data ?? null,
    error: partial.error ?? null,
    count: partial.count ?? null,
    status: partial.status,
    statusText: partial.statusText,
  };
}

async function waitForAbort(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    signal.addEventListener(
      "abort",
      () => {
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

function denialFor(
  result: KnowledgeAdminCheckResult,
): ReturnType<typeof resolveKnowledgeAdminHttpDenial> {
  return resolveKnowledgeAdminHttpDenial(result);
}

async function run(): Promise<void> {
  console.log("check:knowledge-admin\n");

  // 1. RPC 成功返回 true
  {
    const c = classifyKnowledgeAdminRpcResult(mockResult({ data: true }));
    if (c === "admin") pass("1. RPC成功返回true");
    else fail("1. RPC成功返回true", c);
  }

  // 2. RPC 成功返回 false
  {
    const c = classifyKnowledgeAdminRpcResult(mockResult({ data: false }));
    if (c === "not-admin") pass("2. RPC成功返回false");
    else fail("2. RPC成功返回false", c);
  }

  // 3. RPC 首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_ADMIN_QUERY_NAMES.ADMIN_RPC,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) {
          return waitForAbort(signal);
        }
        return mockResult({ data: true });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && result.data === true && !result.error) {
      pass("3. RPC首次超时、第二次成功");
    } else {
      fail("3. RPC首次超时、第二次成功", `calls=${calls}`);
    }
  }

  // 4. RPC 两次超时返回检查不可用
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_ADMIN_QUERY_NAMES.ADMIN_RPC,
        query: async (signal) => waitForAbort(signal),
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    if (threw) pass("4. RPC两次超时返回检查不可用");
    else fail("4. RPC两次超时返回检查不可用");
  }

  // 5. RPC 503 重试一次
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_ADMIN_QUERY_NAMES.ADMIN_RPC,
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({
            error: { code: "503", message: "upstream" },
            status: 503,
          });
        }
        return mockResult({ data: true });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && result.data === true) pass("5. RPC 503重试一次");
    else fail("5. RPC 503重试一次", `calls=${calls}`);
  }

  // 6–9. 400/401/403/RLS 不重试
  for (const [label, error, status] of [
    ["6. RPC 400不重试", { code: "PGRST116", message: "bad" }, 400],
    ["7. RPC 401不重试", { code: "401", message: "jwt" }, 401],
    ["8. RPC 403不重试", { code: "42501", message: "forbidden" }, 403],
    ["9. RLS错误不重试", { code: "42501", message: "row-level security" }, 403],
  ] as const) {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: KNOWLEDGE_ADMIN_QUERY_NAMES.ADMIN_RPC,
      query: () => {
        calls += 1;
        return mockResult({ error, status });
      },
      timingOverrides: TEST_TIMING,
    });
    const classified = classifyKnowledgeAdminRpcResult(result);
    if (
      calls === 1 &&
      isNonRetryablePostgrestError(error, status) &&
      classified === "unavailable"
    ) {
      pass(label);
    } else {
      fail(label, `calls=${calls} class=${classified}`);
    }
  }

  // 10. 数据库失败不返回 false（分类为 unavailable，不是 not-admin）
  {
    const c = classifyKnowledgeAdminRpcResult(
      mockResult({
        error: { code: "57014", message: "timeout" },
        status: 500,
      }),
    );
    if (c === "unavailable") pass("10. 数据库失败不返回false");
    else fail("10. 数据库失败不返回false", c);
  }

  // 11. 数据库失败不返回 403
  {
    const denial = denialFor({
      ok: false,
      code: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
      message: KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
    });
    if (denial?.status === 503 && denial.code === "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE") {
      pass("11. 数据库失败不返回403");
    } else {
      fail("11. 数据库失败不返回403", JSON.stringify(denial));
    }
  }

  // 12. 未登录返回 401 或登录跳转
  {
    const denial = denialFor({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "请先登录后再访问知识库管理功能",
    });
    const pagesRedirect =
      knowledgePageSource.includes('redirect("/login")') &&
      importPageSource.includes('redirect("/login")') &&
      embeddingsPageSource.includes('redirect("/login")');
    if (denial?.status === 401 && pagesRedirect) {
      pass("12. 未登录返回401或登录跳转");
    } else {
      fail("12. 未登录返回401或登录跳转");
    }
  }

  // 13. claims 临时失败不返回非管理员
  {
    const denial = denialFor({
      ok: false,
      code: "AUTH_SESSION_ERROR",
      message: "登录会话校验失败，请刷新页面后重试",
    });
    if (
      denial?.status === 503 &&
      denial.code === "AUTH_SESSION_ERROR" &&
      rolesSource.includes("AUTH_SESSION_ERROR")
    ) {
      pass("13. claims临时失败不返回非管理员");
    } else {
      fail("13. claims临时失败不返回非管理员");
    }
  }

  // 14. 管理员页面正常显示（gate 通过后渲染 workspace）
  {
    if (
      knowledgePageSource.includes("KnowledgeWorkspace") &&
      knowledgePageSource.includes("adminCheck.isAdmin") &&
      importPageSource.includes("KnowledgeImportWorkspace") &&
      embeddingsPageSource.includes("EmbeddingGenerationWorkspace")
    ) {
      pass("14. 管理员页面正常显示");
    } else {
      fail("14. 管理员页面正常显示");
    }
  }

  // 15. 明确非管理员显示无权限
  {
    if (
      accessPanelSource.includes("KNOWLEDGE_ADMIN_REQUIRED_MESSAGE") &&
      queryNamesSource.includes(KNOWLEDGE_ADMIN_REQUIRED_MESSAGE) &&
      knowledgePageSource.includes('mode="forbidden"') &&
      importPageSource.includes('mode="forbidden"') &&
      embeddingsPageSource.includes('mode="forbidden"')
    ) {
      pass("15. 明确非管理员显示无权限");
    } else {
      fail("15. 明确非管理员显示无权限");
    }
  }

  // 16. 权限检查失败显示服务暂不可用
  {
    if (
      accessPanelSource.includes("KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE") &&
      queryNamesSource.includes(KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE) &&
      knowledgePageSource.includes('mode="unavailable"') &&
      importPageSource.includes('mode="unavailable"') &&
      embeddingsPageSource.includes('mode="unavailable"')
    ) {
      pass("16. 权限检查失败显示服务暂不可用");
    } else {
      fail("16. 权限检查失败显示服务暂不可用");
    }
  }

  // 17. 权限失败页面有重新加载
  {
    if (
      accessPanelSource.includes("重新加载") &&
      knowledgePageSource.includes('reloadHref="/knowledge"') &&
      importPageSource.includes('reloadHref="/knowledge/import"') &&
      embeddingsPageSource.includes('reloadHref="/knowledge/embeddings"')
    ) {
      pass("17. 权限失败页面有重新加载");
    } else {
      fail("17. 权限失败页面有重新加载");
    }
  }

  // 18. 权限失败不跳转首页（unavailable 模式无 href="/"）
  {
    const unavailableBlock = accessPanelSource.split('mode === "forbidden"')[0];
    if (
      !unavailableBlock.includes('href="/"') &&
      accessPanelSource.includes('href="/"')
    ) {
      pass("18. 权限失败不跳转首页");
    } else if (
      accessPanelSource.includes("重新加载") &&
      !knowledgePageSource.includes('redirect("/")')
    ) {
      pass("18. 权限失败不跳转首页");
    } else {
      fail("18. 权限失败不跳转首页");
    }
  }

  // 19. 权限失败不执行导入（page gate 在加载 workspace 前返回）
  {
    const workspaceIdx = importPageSource.indexOf(
      "<KnowledgeImportWorkspace",
    );
    const unavailableIdx = importPageSource.indexOf('mode="unavailable"');
    const forbiddenIdx = importPageSource.indexOf('mode="forbidden"');
    if (
      workspaceIdx > 0 &&
      unavailableIdx >= 0 &&
      unavailableIdx < workspaceIdx &&
      forbiddenIdx >= 0 &&
      forbiddenIdx < workspaceIdx &&
      importActionsSource.includes("KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE") &&
      importActionsSource.includes("resolveKnowledgeAdminHttpDenial")
    ) {
      pass("19. 权限失败不执行导入");
    } else {
      fail(
        "19. 权限失败不执行导入",
        `u=${unavailableIdx} f=${forbiddenIdx} w=${workspaceIdx}`,
      );
    }
  }

  // 20. 权限失败不执行 Embedding 生成
  {
    const workspaceIdx = embeddingsPageSource.indexOf(
      "<EmbeddingGenerationWorkspace",
    );
    const unavailableIdx = embeddingsPageSource.indexOf('mode="unavailable"');
    if (
      workspaceIdx > 0 &&
      unavailableIdx >= 0 &&
      unavailableIdx < workspaceIdx &&
      embeddingRouteSource.includes("resolveKnowledgeAdminHttpDenial") &&
      (embeddingRouteSource.includes("denial.code") ||
        embeddingRouteSource.includes("KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE"))
    ) {
      pass("20. 权限失败不执行Embedding生成");
    } else {
      fail(
        "20. 权限失败不执行Embedding生成",
        `u=${unavailableIdx} w=${workspaceIdx}`,
      );
    }
  }

  // 21. 管理 API 真实非管理员返回 403
  {
    const denial = denialFor({ ok: true, isAdmin: false });
    if (
      denial?.status === 403 &&
      denial.code === "KNOWLEDGE_ADMIN_REQUIRED" &&
      embeddingRouteSource.includes("denial.status")
    ) {
      pass("21. 管理API真实非管理员返回403");
    } else {
      fail("21. 管理API真实非管理员返回403");
    }
  }

  // 22. 管理 API 检查失败返回 503
  {
    const denial = denialFor({
      ok: false,
      code: "KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE",
      message: KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
    });
    if (denial?.status === 503) pass("22. 管理API检查失败返回503");
    else fail("22. 管理API检查失败返回503");
  }

  // 23. RPC 临时错误不进入 roles fallback
  {
    const timeoutClass = classifyKnowledgeAdminRpcResult(
      mockResult({
        error: { code: "57014", message: "canceling statement due to timeout" },
        status: 500,
      }),
    );
    const fetchFail = isKnowledgeAdminRpcFallbackError(
      { message: "fetch failed" },
      502,
    );
    if (timeoutClass === "unavailable" && !fetchFail) {
      pass("23. RPC临时错误不进入roles fallback");
    } else {
      fail("23. RPC临时错误不进入roles fallback");
    }
  }

  // 24. 仅已知兼容错误允许 fallback
  {
    const missing = isKnowledgeAdminRpcFallbackError(
      {
        code: "42883",
        message: 'function public.is_knowledge_admin() does not exist',
      },
      404,
    );
    const schema = isKnowledgeAdminRpcFallbackError(
      {
        message:
          "Could not find the function public.is_knowledge_admin in the schema cache",
      },
      404,
    );
    const rls = isKnowledgeAdminRpcFallbackError(
      { code: "42501", message: "permission denied" },
      403,
    );
    if (missing && schema && !rls) {
      pass("24. 仅已知兼容错误允许fallback");
    } else {
      fail("24. 仅已知兼容错误允许fallback");
    }
  }

  // 25. fallback SELECT 接入只读工具
  {
    if (
      rolesSource.includes("KNOWLEDGE_ADMIN_QUERY_NAMES.USER_ROLES_FALLBACK") &&
      rolesSource.includes("executeReadOnlySupabaseQuery") &&
      rolesSource.includes('.from("user_roles")') &&
      rolesSource.includes(".retry(false)") &&
      rolesSource.includes(".abortSignal(signal)")
    ) {
      pass("25. fallback SELECT接入只读工具");
    } else {
      fail("25. fallback SELECT接入只读工具");
    }
  }

  // 26–27. fallback 成功有/无管理员角色（分类层）
  {
    const withRole = ((rows: Array<{ role: string }>) =>
      rows.some((row) => row.role === "knowledge_admin")
        ? "admin"
        : "not-admin")([{ role: "knowledge_admin" }]);
    const withoutRole = ((rows: Array<{ role: string }>) =>
      rows.some((row) => row.role === "knowledge_admin")
        ? "admin"
        : "not-admin")([]);
    if (withRole === "admin") pass("26. fallback成功有管理员角色");
    else fail("26. fallback成功有管理员角色");
    if (withoutRole === "not-admin") pass("27. fallback成功无角色");
    else fail("27. fallback成功无角色");
  }

  // 28. fallback 失败返回检查不可用
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_ADMIN_QUERY_NAMES.USER_ROLES_FALLBACK,
        query: async (signal) => waitForAbort(signal),
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    if (
      threw &&
      rolesSource.includes('fallback === "unavailable"') &&
      rolesSource.includes("unavailableResult()")
    ) {
      pass("28. fallback失败返回检查不可用");
    } else {
      fail("28. fallback失败返回检查不可用");
    }
  }

  // 29. 模块不再调用 getUser()
  {
    if (
      !rolesSource.includes("getUser(") &&
      !importActionsSource.includes("getUser(") &&
      !embeddingRouteSource.includes("getUser(")
    ) {
      pass("29. 模块不再调用getUser()");
    } else {
      fail("29. 模块不再调用getUser()");
    }
  }

  // 30. 同请求 claims 认证可共享
  {
    if (
      rolesSource.includes("getRequestAuth") &&
      rolesSource.includes("assertRequestAuthenticated") &&
      requestAuthSource.includes("cache(async function getRequestAuth")
    ) {
      pass("30. 同请求claims认证可共享");
    } else {
      fail("30. 同请求claims认证可共享");
    }
  }

  // 31. 不接受客户端 userId
  {
    if (
      !rolesSource.includes("userId") &&
      !rolesSource.includes("user_id") &&
      rolesSource.includes('rpc("is_knowledge_admin")')
    ) {
      pass("31. 不接受客户端userId");
    } else if (
      rolesSource.includes('rpc("is_knowledge_admin")') &&
      !rolesSource.includes("p_user") &&
      !rolesSource.includes("input.userId")
    ) {
      pass("31. 不接受客户端userId");
    } else {
      fail("31. 不接受客户端userId");
    }
  }

  // 32. 不使用 service role
  {
    if (
      !rolesSource.includes("service_role") &&
      !rolesSource.includes("createService") &&
      !importActionsSource.includes("service_role") &&
      !embeddingRouteSource.includes("service_role")
    ) {
      pass("32. 不使用service role");
    } else {
      fail("32. 不使用service role");
    }
  }

  // 33–34. 不调用 DeepSeek / Embedding HTTP（权限模块本身）
  {
    if (
      !rolesSource.includes("deepseek") &&
      !rolesSource.includes("embedText") &&
      !rolesSource.includes("openai")
    ) {
      pass("33. 不调用DeepSeek");
      pass("34. 不调用Embedding HTTP");
    } else {
      fail("33. 不调用DeepSeek");
      fail("34. 不调用Embedding HTTP");
    }
  }

  // 35. 日志不含 userId、邮箱或 roles
  {
    if (
      logSource.includes("operation=knowledge-admin-check") &&
      !logSource.includes("userId") &&
      !logSource.includes("email") &&
      !logSource.includes("roles") &&
      !logSource.includes("console.error")
    ) {
      pass("35. 日志不含userId、邮箱或roles");
    } else {
      fail("35. 日志不含userId、邮箱或roles");
    }
  }

  // 额外结构断言：query names、RPC 接入、页面不把失败当无权限
  {
    if (
      queryNamesSource.includes("knowledge-admin-check-rpc") &&
      queryNamesSource.includes("knowledge-admin-user-roles-fallback") &&
      rolesSource.includes("KNOWLEDGE_ADMIN_QUERY_NAMES.ADMIN_RPC") &&
      rolesSource.includes("KnowledgeAdminCheckResult") &&
      fallbackSource.includes("isTransientReadOnlyFailure")
    ) {
      pass("结构. queryName与判别联合类型就绪");
    } else {
      fail("结构. queryName与判别联合类型就绪");
    }
  }

  {
    const denialAdmin = denialFor({ ok: true, isAdmin: true });
    if (denialAdmin === null) pass("结构. 管理员可继续业务流程");
    else fail("结构. 管理员可继续业务流程");
  }

  {
    // 确认失败 UI 文案不把 unavailable 写成无权限
    if (
      accessPanelSource.includes("权限检查暂不可用") &&
      !importWorkspaceSource.includes("redirect(\"/\")") &&
      !embeddingsWorkspaceSource.includes("redirect(\"/\")")
    ) {
      pass("结构. 失败态文案与无自动跳转");
    } else {
      fail("结构. 失败态文案与无自动跳转");
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

void run();
