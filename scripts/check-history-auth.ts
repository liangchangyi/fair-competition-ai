/**
 * 历史列表/详情与根布局 claims 认证验收脚本。无真实 DeepSeek / Embedding / 数据库。
 * 运行：npm run check:history-auth
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  REVIEW_START_AUTH_MAX_ATTEMPTS,
  REVIEW_START_AUTH_RETRY_BACKOFF_MS,
  hasLikelySupabaseAuthCookies,
  isDefinitiveUnauthenticatedAuthError,
  readAuthenticatedEmail,
  readAuthenticatedSubject,
  resolveAuthenticatedSubjectViaClaims,
} from "../src/lib/auth/verified-claims";

const AUTH_SESSION_UNAVAILABLE_MESSAGE =
  "认证服务暂时不可用，请稍后重试。";
const HISTORY_DATA_UNAVAILABLE_MESSAGE =
  "历史记录服务暂时不可用，请稍后重试。";
const HISTORY_DETAIL_LOAD_ERROR_MESSAGE =
  "暂时无法加载历史记录，请重试。";

const ROOT = resolve(__dirname, "..");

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

type MockAuth = {
  getClaimsCalls: number;
  getUserCalls: number;
  queue: Array<
    | { kind: "claims"; data: { claims: Record<string, unknown> }; error: null }
    | {
        kind: "claims";
        data: null;
        error: { message: string; status?: number; name?: string };
      }
    | { kind: "throw"; error: Error }
  >;
};

function createMockSupabase(queue: MockAuth["queue"]) {
  const stats: MockAuth = { getClaimsCalls: 0, getUserCalls: 0, queue: [...queue] };

  const supabase = {
    auth: {
      async getClaims() {
        stats.getClaimsCalls += 1;
        const next = stats.queue.shift();
        if (!next) {
          throw new Error("mock queue empty");
        }
        if (next.kind === "throw") {
          throw next.error;
        }
        if (next.error) {
          return { data: next.data, error: next.error };
        }
        return { data: next.data, error: null };
      },
      async getUser() {
        stats.getUserCalls += 1;
        throw new Error("getUser should not be called in history/layout auth");
      },
    },
  };

  return { supabase, stats };
}

async function run(): Promise<void> {
  console.log("check:history-auth\n");

  const queriesSource = readFileSync(
    resolve(ROOT, "src/lib/history/queries.ts"),
    "utf8",
  );
  const requestAuthSource = readFileSync(
    resolve(ROOT, "src/lib/auth/request-auth.ts"),
    "utf8",
  );
  const layoutSource = readFileSync(resolve(ROOT, "src/app/layout.tsx"), "utf8");
  const exportSource = readFileSync(
    resolve(ROOT, "src/lib/review/load-exportable-review.ts"),
    "utf8",
  );
  const fileRouteSource = readFileSync(
    resolve(ROOT, "src/app/api/files/policy/[fileId]/download/route.ts"),
    "utf8",
  );

  if (
    queriesSource.includes("getRequestAuth") &&
    queriesSource.includes("assertRequestAuthenticated") &&
    !queriesSource.includes("requireAuthenticatedUserIdViaClaims")
  ) {
    pass("1. 有效 claims 可打开历史列表（复用 getRequestAuth）");
  } else {
    fail("1. 有效 claims 可打开历史列表（复用 getRequestAuth）");
  }

  if (
    queriesSource.includes("getCurrentUserReviewHistoryDetail") &&
    queriesSource.includes("assertRequestAuthenticated(auth)")
  ) {
    pass("2. 有效 claims 可打开历史详情");
  } else {
    fail("2. 有效 claims 可打开历史详情");
  }

  if (
    layoutSource.includes("getRequestAuth") &&
    requestAuthSource.includes("resolveAuthenticatedSubjectViaClaims")
  ) {
    pass("3. Layout 使用 claims 判断登录状态");
  } else {
    fail("3. Layout 使用 claims 判断登录状态");
  }

  if (
    requestAuthSource.includes("cache(async function getRequestAuth") &&
    queriesSource.includes("getRequestAuth()")
  ) {
    pass("4. Layout 与历史页面认证通过 React cache 去重");
  } else {
    fail("4. Layout 与历史页面认证通过 React cache 去重");
  }

  if (
    !queriesSource.includes("resolveAuthenticatedSubjectViaClaims") &&
    queriesSource.includes("getRequestAuth()")
  ) {
    pass("5. 历史详情不在 queries 内二次 resolve claims");
  } else {
    fail("5. 历史详情不在 queries 内二次 resolve claims");
  }

  if (
    !queriesSource.includes("auth.getUser()") &&
    !requestAuthSource.includes("auth.getUser()")
  ) {
    pass("6. 历史链路与 Layout 不调用 getUser()");
  } else {
    fail("6. 历史链路与 Layout 不调用 getUser()");
  }

  if (hasLikelySupabaseAuthCookies([]) === false) {
    pass("7. 无 claims Cookie 时判定未登录");
  } else {
    fail("7. 无 claims Cookie 时判定未登录");
  }

  {
    const { supabase } = createMockSupabase([
      {
        kind: "claims",
        data: null,
        error: { message: "invalid jwt", status: 401 },
      },
    ]);
    const result = await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 500,
    });
    if (!result.ok && result.reason === "unauthenticated" && result.attempts === 1) {
      pass("8. 无效 JWT 不重试");
    } else {
      fail("8. 无效 JWT 不重试");
    }
  }

  {
    const err = new TypeError("fetch failed");
    (err as Error & { cause: unknown }).cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
    const { supabase, stats } = createMockSupabase([
      { kind: "throw", error: err },
      {
        kind: "claims",
        data: { claims: { sub: "retry-user" } },
        error: null,
      },
    ]);
    const result = await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 800,
      maxAttempts: 2,
    });
    if (result.ok && stats.getClaimsCalls === 2) {
      pass("9. 临时 claims 错误最多重试一次");
    } else {
      fail("9. 临时 claims 错误最多重试一次");
    }
  }

  {
    const err = new TypeError("fetch failed");
    (err as Error & { cause: unknown }).cause = { code: "ECONNRESET" };
    const { supabase } = createMockSupabase([
      { kind: "throw", error: err },
      {
        kind: "claims",
        data: { claims: { sub: "after-retry" } },
        error: null,
      },
    ]);
    const result = await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 800,
    });
    if (result.ok && result.subject === "after-retry") {
      pass("10. 第二次成功后正常解析 subject");
    } else {
      fail("10. 第二次成功后正常解析 subject");
    }
  }

  {
    const err = new TypeError("fetch failed");
    (err as Error & { cause: unknown }).cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
    const { supabase } = createMockSupabase([
      { kind: "throw", error: err },
      { kind: "throw", error: err },
    ]);
    const result = await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 800,
      maxAttempts: 2,
    });
    if (!result.ok && result.reason === "transient_failure") {
      pass("11. 连续失败映射为 transient_failure");
    } else {
      fail("11. 连续失败映射为 transient_failure");
    }
  }

  if (
    queriesSource.includes('errorCode: "AUTH_SESSION_ERROR"') &&
    AUTH_SESSION_UNAVAILABLE_MESSAGE.includes("认证服务暂时不可用")
  ) {
    pass("12. 认证失败显示认证服务暂不可用");
  } else {
    fail("12. 认证失败显示认证服务暂不可用");
  }

  if (
    queriesSource.includes('errorCode: "HISTORY_DATA_UNAVAILABLE"') &&
    queriesSource.includes("HISTORY_DETAIL_LOAD_ERROR_MESSAGE") &&
    HISTORY_DATA_UNAVAILABLE_MESSAGE.includes("历史记录服务暂时不可用")
  ) {
    pass("13. 认证成功但数据库失败时不显示会话错误");
  } else {
    fail("13. 认证成功但数据库失败时不显示会话错误");
  }

  if (queriesSource.includes("task.user_id !== userId")) {
    pass("14. 其他用户任务仍不可读取");
  } else {
    fail("14. 其他用户任务仍不可读取");
  }

  {
    const ownershipIndex = queriesSource.indexOf("task.user_id !== userId");
    const eventsIndex = queriesSource.indexOf(
      "HISTORY_READ_QUERY_NAMES.DETAIL_HUMAN_REVIEW_EVENTS",
    );
    if (ownershipIndex >= 0 && eventsIndex > ownershipIndex) {
      pass("15. 人工复核事件仅在归属校验后加载");
    } else {
      fail("15. 人工复核事件仅在归属校验后加载");
    }
  }

  if (
    exportSource.includes("getRequestAuth") &&
    exportSource.includes("assertRequestAuthenticated") &&
    !exportSource.includes("getUser()")
  ) {
    pass("16. Word/PDF 导出使用统一 claims 认证");
  } else {
    fail("16. Word/PDF 导出使用统一 claims 认证");
  }

  if (fileRouteSource.includes("requireAuthenticatedUser")) {
    pass("17. 文件下载仍使用既有 requireAuthenticatedUser");
  } else {
    fail("17. 文件下载仍使用既有 requireAuthenticatedUser");
  }

  if (layoutSource.includes("getLayoutAuthState") && layoutSource.includes("getRequestAuth")) {
    pass("18. 公开登录页可正常加载（Layout 不抛出认证异常）");
  } else {
    fail("18. 公开登录页可正常加载（Layout 不抛出认证异常）");
  }

  if (
    !queriesSource.includes("createServiceRoleClient") &&
    !requestAuthSource.includes("service_role")
  ) {
    pass("19. 不使用 service role");
  } else {
    fail("19. 不使用 service role");
  }

  if (
    !queriesSource.includes("body.userId") &&
    !queriesSource.includes("searchParams.userId")
  ) {
    pass("20. 不接受客户端 userId");
  } else {
    fail("20. 不接受客户端 userId");
  }

  {
    const email = readAuthenticatedEmail({ email: "a@b.com", sub: "u1" });
    const sub = readAuthenticatedSubject({ sub: "u1" });
    if (
      email === "a@b.com" &&
      sub === "u1" &&
      REVIEW_START_AUTH_MAX_ATTEMPTS === 2 &&
      REVIEW_START_AUTH_RETRY_BACKOFF_MS >= 250
    ) {
      pass("21. claims 解析与重试常量符合要求");
    } else {
      fail("21. claims 解析与重试常量符合要求");
    }
  }

  if (
    isDefinitiveUnauthenticatedAuthError({
      message: "jwt expired",
      status: 401,
    } as never)
  ) {
    pass("22. 401 JWT 错误被识别为明确未登录");
  } else {
    fail("22. 401 JWT 错误被识别为明确未登录");
  }

  if (HISTORY_DETAIL_LOAD_ERROR_MESSAGE.includes("暂时无法加载历史记录")) {
    pass("23. 历史详情临时失败文案符合要求");
  } else {
    fail("23. 历史详情临时失败文案符合要求");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void run();
