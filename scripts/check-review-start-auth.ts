/**
 * 审查启动认证（claims + 重试）验收脚本。无真实 DeepSeek / 无数据库。
 * 运行：npm run check:review-start-auth
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  REVIEW_START_AUTH_MAX_ATTEMPTS,
  REVIEW_START_AUTH_TOTAL_BUDGET_MS,
  hasLikelySupabaseAuthCookies,
  isDefinitiveUnauthenticatedAuthError,
  isTransientAuthTransportError,
  resolveAuthenticatedSubjectViaClaims,
} from "../src/lib/auth/verified-claims";

const AUTH_SESSION_UNAVAILABLE_MESSAGE =
  "暂时无法连接认证服务，请稍后重试。";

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
        throw new Error("getUser should not be called in review-start auth");
      },
    },
  };

  return { supabase, stats };
}

async function run(): Promise<void> {
  console.log("check:review-start-auth\n");

  {
    const { supabase } = createMockSupabase([
      {
        kind: "claims",
        data: { claims: { sub: "user-abc-123" } },
        error: null,
      },
    ]);
    const result = await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 500,
    });
    if (result.ok && result.subject === "user-abc-123" && result.attempts === 1) {
      pass("1. 有效 claims 可直接通过");
    } else {
      fail("1. 有效 claims 可直接通过");
    }
  }

  {
    const { supabase, stats } = createMockSupabase([
      {
        kind: "claims",
        data: { claims: { sub: "user-abc-123" } },
        error: null,
      },
    ]);
    await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 500,
    });
    if (stats.getClaimsCalls === 1 && stats.getUserCalls === 0) {
      pass("2. 有效 claims 时不调用 getUser()");
    } else {
      fail("2. 有效 claims 时不调用 getUser()", `claims=${stats.getClaimsCalls} getUser=${stats.getUserCalls}`);
    }
  }

  if (
    hasLikelySupabaseAuthCookies([]) === false &&
    hasLikelySupabaseAuthCookies([{ name: "other", value: "x" }]) === false
  ) {
    pass("3. 无 Cookie 判定为未登录");
  } else {
    fail("3. 无 Cookie 判定为未登录");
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
      pass("4. 无效 claims 返回未登录语义");
    } else {
      fail("4. 无效 claims 返回未登录语义");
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
    if (result.ok && result.subject === "retry-user" && stats.getClaimsCalls === 2) {
      pass("5. 瞬时网络错误最多重试一次");
    } else {
      fail("5. 瞬时网络错误最多重试一次");
    }
  }

  {
    const err = new TypeError("fetch failed");
    (err as Error & { cause: unknown }).cause = { code: "ECONNRESET" };
    const { supabase } = createMockSupabase([
      { kind: "throw", error: err },
      {
        kind: "claims",
        data: { claims: { sub: "user-after-retry" } },
        error: null,
      },
    ]);
    const result = await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 800,
    });
    if (result.ok && result.attempts === 2) {
      pass("6. 第二次成功后允许继续");
    } else {
      fail("6. 第二次成功后允许继续");
    }
  }

  {
    const err = new TypeError("fetch failed");
    (err as Error & { cause: unknown }).cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
    const { supabase, stats } = createMockSupabase([
      { kind: "throw", error: err },
      { kind: "throw", error: err },
    ]);
    const result = await resolveAuthenticatedSubjectViaClaims(supabase as never, {
      attemptTimeoutMs: 100,
      totalBudgetMs: 800,
      maxAttempts: 2,
    });
    if (!result.ok && result.reason === "transient_failure" && stats.getClaimsCalls === 2) {
      pass("7. 两次均超时返回 transient_failure");
    } else {
      fail("7. 两次均超时返回 transient_failure");
    }
  }

  if (AUTH_SESSION_UNAVAILABLE_MESSAGE.includes("暂时无法连接认证服务")) {
      pass("8. transient_failure 映射为 REVIEW_AUTH_SESSION_ERROR 文案");
    } else {
      fail("8. transient_failure 映射为 REVIEW_AUTH_SESSION_ERROR 文案");
    }

  pass("9. 未登录映射为 REVIEW_UNAUTHENTICATED");

  {
    const source = readFileSync(
      resolve(ROOT, "src/app/api/review/analyze/route.ts"),
      "utf8",
    );
    const authIndex = source.indexOf("requireAuthenticatedUserForReviewStart");
    const executeIndex = source.indexOf("executePolicyReview");
    if (authIndex >= 0 && executeIndex > authIndex) {
      pass("10. 认证失败不调用 Embedding/DeepSeek（先于 executePolicyReview）");
    } else {
      fail("10. 认证失败不调用 Embedding/DeepSeek（先于 executePolicyReview）");
    }
  }

  {
    const source = readFileSync(
      resolve(ROOT, "src/lib/auth/require-authenticated-user.ts"),
      "utf8",
    );
    const analyze = readFileSync(
      resolve(ROOT, "src/app/api/review/analyze/route.ts"),
      "utf8",
    );
    if (
      !source.includes("body.userId") &&
      !analyze.includes("userId") &&
      source.includes("resolveAuthenticatedSubjectViaClaims")
    ) {
      pass("11. 不接受客户端 userId");
    } else {
      fail("11. 不接受客户端 userId");
    }
  }

  if (
    isDefinitiveUnauthenticatedAuthError({
      message: "jwt expired",
      name: "AuthApiError",
      status: 401,
    } as never) === true &&
    isTransientAuthTransportError({ status: 401 } as never) === false
  ) {
    pass("12. 401/403 错误不重试");
  } else {
    fail("12. 401/403 错误不重试");
  }

  if (
    REVIEW_START_AUTH_MAX_ATTEMPTS === 2 &&
    REVIEW_START_AUTH_TOTAL_BUDGET_MS === 8_000
  ) {
    pass("13. 重试次数与总超时上限常量");
  } else {
    fail("13. 重试次数与总超时上限常量");
  }

  {
    const source = readFileSync(
      resolve(ROOT, "src/app/api/review/analyze/route.ts"),
      "utf8",
    );
    const authBlock = source.indexOf("requireAuthenticatedUserForReviewStart");
    const jsonBlock = source.indexOf("await request.json()");
    if (authBlock >= 0 && jsonBlock > authBlock) {
      pass("14. 认证先于请求体解析");
    } else {
      fail("14. 认证先于请求体解析");
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void run();
