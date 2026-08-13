/**
 * 登录/注册/退出错误映射验收脚本。无真实 Supabase 写操作。
 * 运行：npm run check:auth-errors
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  mapAuthOperationError,
  validateAuthSignInInput,
  validateAuthSignUpInput,
} from "../src/lib/auth/map-auth-operation-error";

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

function run(): void {
  console.log("check:auth-errors\n");

  const actionsSource = readFileSync(
    resolve(ROOT, "src/app/login/actions.ts"),
    "utf8",
  );
  const formSource = readFileSync(
    resolve(ROOT, "src/components/auth/auth-form.tsx"),
    "utf8",
  );
  const logSource = readFileSync(
    resolve(ROOT, "src/lib/auth/auth-operation-log.ts"),
    "utf8",
  );

  {
    const result = validateAuthSignInInput("", "password123");
    if (result?.code === "AUTH_INPUT_INVALID") {
      pass("1. 空邮箱被拒绝");
    } else {
      fail("1. 空邮箱被拒绝");
    }
  }

  {
    const result = validateAuthSignInInput("not-an-email", "password123");
    if (result?.code === "AUTH_INPUT_INVALID") {
      pass("2. 无效邮箱格式被拒绝");
    } else {
      fail("2. 无效邮箱格式被拒绝");
    }
  }

  {
    const result = validateAuthSignInInput("user@example.com", "");
    if (result?.code === "AUTH_INPUT_INVALID" && result.message.includes("密码")) {
      pass("3. 空密码被拒绝");
    } else {
      fail("3. 空密码被拒绝");
    }
  }

  {
    const mapped = mapAuthOperationError(
      { message: "Invalid login credentials", status: 400 },
      "sign-in",
    );
    if (mapped.code === "AUTH_INVALID_CREDENTIALS") {
      pass("4. 无效登录凭证映射为 AUTH_INVALID_CREDENTIALS");
    } else {
      fail("4. 无效登录凭证映射为 AUTH_INVALID_CREDENTIALS");
    }
  }

  {
    const mapped = mapAuthOperationError(
      { message: "Invalid login credentials", status: 400 },
      "sign-in",
    );
    if (mapped.message === "邮箱或密码错误，请重新输入。") {
      pass("5. 登录提示不区分邮箱或密码");
    } else {
      fail("5. 登录提示不区分邮箱或密码", mapped.message);
    }
  }

  {
    const mapped = mapAuthOperationError(
      { message: "Email not confirmed", status: 400 },
      "sign-in",
    );
    if (mapped.code === "AUTH_EMAIL_NOT_CONFIRMED") {
      pass("6. 邮箱未确认映射正确");
    } else {
      fail("6. 邮箱未确认映射正确");
    }
  }

  {
    const mapped = mapAuthOperationError({ message: "Too many requests", status: 429 }, "sign-in");
    if (mapped.code === "AUTH_RATE_LIMITED") {
      pass("7. 登录429映射为 AUTH_RATE_LIMITED");
    } else {
      fail("7. 登录429映射为 AUTH_RATE_LIMITED");
    }
  }

  {
    const err = new TypeError("fetch failed");
    (err as Error & { cause: unknown }).cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
    const mapped = mapAuthOperationError(err, "sign-in");
    if (mapped.code === "AUTH_SERVICE_UNAVAILABLE") {
      pass("8. 登录ConnectTimeout映射为 AUTH_SERVICE_UNAVAILABLE");
    } else {
      fail("8. 登录ConnectTimeout映射为 AUTH_SERVICE_UNAVAILABLE");
    }
  }

  {
    const mapped = mapAuthOperationError({ message: "Internal Server Error", status: 503 }, "sign-in");
    if (mapped.code === "AUTH_SERVICE_UNAVAILABLE") {
      pass("9. 登录5xx映射为服务暂不可用");
    } else {
      fail("9. 登录5xx映射为服务暂不可用");
    }
  }

  {
    const mapped = mapAuthOperationError(
      { name: "NetworkError", message: "NetworkError when attempting to fetch resource." },
      "sign-in",
    );
    if (mapped.code === "AUTH_NETWORK_ERROR") {
      pass("10. 浏览器明确离线映射为 AUTH_NETWORK_ERROR");
    } else {
      fail("10. 浏览器明确离线映射为 AUTH_NETWORK_ERROR");
    }
  }

  {
    const mapped = mapAuthOperationError({ message: "Something unexpected" }, "sign-in");
    if (mapped.code === "AUTH_SIGN_IN_FAILED") {
      pass("11. 未知登录错误映射为 AUTH_SIGN_IN_FAILED");
    } else {
      fail("11. 未知登录错误映射为 AUTH_SIGN_IN_FAILED");
    }
  }

  {
    const result = validateAuthSignUpInput("bad", "short");
    if (
      result?.code === "AUTH_SIGN_UP_INPUT_INVALID" ||
      (result && result.code === "AUTH_SIGN_UP_INPUT_INVALID")
    ) {
      pass("12. 注册输入无效映射正确");
    } else {
      fail("12. 注册输入无效映射正确", result?.code);
    }
  }

  {
    const mapped = mapAuthOperationError(
      { message: "User already registered", status: 422 },
      "sign-up",
    );
    if (
      mapped.code === "AUTH_SIGN_UP_CONFLICT" &&
      mapped.message.includes("可能已注册")
    ) {
      pass("13. 注册冲突使用防账号枚举文案");
    } else {
      fail("13. 注册冲突使用防账号枚举文案");
    }
  }

  {
    const mapped = mapAuthOperationError({ message: "Too many requests", status: 429 }, "sign-up");
    if (mapped.code === "AUTH_SIGN_UP_RATE_LIMITED") {
      pass("14. 注册429映射正确");
    } else {
      fail("14. 注册429映射正确");
    }
  }

  {
    const err = new TypeError("Connect Timeout Error");
    (err as Error & { cause: unknown }).cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
    const mapped = mapAuthOperationError(err, "sign-up");
    if (
      mapped.code === "AUTH_SERVICE_UNAVAILABLE" &&
      !mapped.message.includes("检查输入")
    ) {
      pass("15. 注册ConnectTimeout不显示“检查输入”");
    } else {
      fail("15. 注册ConnectTimeout不显示“检查输入”");
    }
  }

  if (
    actionsSource.includes("AUTH_SIGN_UP_CONFIRMATION_REQUIRED") &&
    formSource.includes('severity={messageSeverity}')
  ) {
    pass("16. 注册成功需确认邮箱时使用信息提示");
  } else {
    fail("16. 注册成功需确认邮箱时使用信息提示");
  }

  if (actionsSource.includes("data.session") && actionsSource.includes('redirect("/")')) {
    pass("17. 注册成功已有会话时正常 redirect");
  } else {
    fail("17. 注册成功已有会话时正常 redirect");
  }

  if (formSource.includes("disabled={pending}") && formSource.includes("type=\"submit\"")) {
    pass("18. 登录提交期间按钮禁用");
  } else {
    fail("18. 登录提交期间按钮禁用");
  }

  if (formSource.includes("registerPending") && formSource.includes("disabled={pending}")) {
    pass("19. 注册提交期间按钮禁用");
  } else {
    fail("19. 注册提交期间按钮禁用");
  }

  if (formSource.includes("useActionState") && formSource.includes("aria-busy={pending}")) {
    pass("20. 快速双击由 pending 状态阻止重复提交");
  } else {
    fail("20. 快速双击由 pending 状态阻止重复提交");
  }

  if (
    !actionsSource.includes("while (") &&
    !actionsSource.includes("maxAttempts") &&
    !actionsSource.includes("setTimeout(") &&
    actionsSource.includes("signInWithPassword")
  ) {
    pass("21. 不自动重试登录");
  } else {
    fail("21. 不自动重试登录");
  }

  if (
    !actionsSource.includes("maxAttempts") &&
    !actionsSource.includes("while (") &&
    actionsSource.includes("signUp")
  ) {
    pass("22. 不自动重试注册");
  } else {
    fail("22. 不自动重试注册");
  }

  if (
    !actionsSource.includes("toSafeAuthMessage") &&
    !formSource.includes("error.message") &&
    actionsSource.includes("mapAuthOperationError")
  ) {
    pass("23. 不输出 Supabase 原始错误");
  } else {
    fail("23. 不输出 Supabase 原始错误");
  }

  if (
    logSource.includes("operation=${input.operation}") &&
    !logSource.includes("password=") &&
    !logSource.includes("email=")
  ) {
    pass("24. 日志不包含邮箱或密码");
  } else {
    fail("24. 日志不包含邮箱或密码");
  }

  {
    const mapped = mapAuthOperationError(errConnectTimeout(), "sign-up");
    if (mapped.message === "认证服务暂时不可用，请稍后重试。") {
      pass("25. 服务不可用统一中文文案");
    } else {
      fail("25. 服务不可用统一中文文案");
    }
  }

  if (actionsSource.includes("logAuthOperation")) {
    pass("26. Server Action 记录安全认证日志");
  } else {
    fail("26. Server Action 记录安全认证日志");
  }

  {
    const proxySource = readFileSync(
      resolve(ROOT, "src/lib/supabase/proxy.ts"),
      "utf8",
    );
    if (
      proxySource.includes("isNextServerActionRequest") &&
      proxySource.includes("next-action") &&
      proxySource.includes("isNextServerActionRequest(request)") &&
      proxySource.indexOf("isNextServerActionRequest(request)") <
        proxySource.indexOf('pathname === "/login"')
    ) {
      pass("27. proxy 不对 Server Action 做登录页重定向");
    } else {
      fail("27. proxy 不对 Server Action 做登录页重定向");
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

function errConnectTimeout(): Error {
  const err = new TypeError("fetch failed");
  (err as Error & { cause: unknown }).cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
  return err;
}

run();
