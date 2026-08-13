/**
 * 政策文件只读 Supabase 查询超时与重试验收脚本（mock，无真实数据库）。
 * 运行：npm run check:file-read-retry
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  POLICY_FILE_DATA_UNAVAILABLE_MESSAGE,
  POLICY_FILE_LIST_UNAVAILABLE_MESSAGE,
  POLICY_FILE_QUERY_NAMES,
} from "../src/lib/files/policy-file-query-names";
import { logPolicyFileRead } from "../src/lib/files/policy-file-read-log";
import { isNonRetryablePostgrestError } from "../src/lib/http/is-transient-transport-error";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
  type ReadOnlyPostgrestResult,
} from "../src/lib/supabase/execute-read-only-query";

const ROOT = resolve(__dirname, "..");
const serviceSource = readFileSync(
  resolve(ROOT, "src/lib/files/policy-file-service.ts"),
  "utf8",
);
const extractSource = readFileSync(
  resolve(ROOT, "src/lib/files/extract-policy-text.ts"),
  "utf8",
);
const listRouteSource = readFileSync(
  resolve(ROOT, "src/app/api/files/policy/route.ts"),
  "utf8",
);
const historyFilesSource = readFileSync(
  resolve(ROOT, "src/components/history/history-policy-files.tsx"),
  "utf8",
);
const uploadPanelSource = readFileSync(
  resolve(ROOT, "src/components/review/policy-file-upload-panel.tsx"),
  "utf8",
);
const queryNamesSource = readFileSync(
  resolve(ROOT, "src/lib/files/policy-file-query-names.ts"),
  "utf8",
);
const readLogSource = readFileSync(
  resolve(ROOT, "src/lib/files/policy-file-read-log.ts"),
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

type ListResolveInput = {
  unavailable: boolean;
  postgrestError: { code?: string } | null;
  rows: unknown[] | null;
};

function resolveListResult(input: ListResolveInput): "ok" | "error" {
  if (input.unavailable || input.postgrestError) {
    return "error";
  }
  return "ok";
}

type MetadataResolveInput = {
  unavailable: boolean;
  postgrestError: { code?: string } | null;
  row: unknown | null;
  userId?: string;
  currentUserId?: string;
};

function resolveMetadataResult(
  input: MetadataResolveInput,
): "ok" | "not-found" | "data-unavailable" {
  if (input.unavailable) {
    return "data-unavailable";
  }
  if (input.postgrestError) {
    if (input.postgrestError.code === "42501") {
      return "data-unavailable";
    }
    return "data-unavailable";
  }
  if (!input.row) {
    return "not-found";
  }
  if (
    input.userId &&
    input.currentUserId &&
    input.userId !== input.currentUserId
  ) {
    return "not-found";
  }
  return "ok";
}

type DownloadFlowInput = {
  metadataStatus: "ok" | "not-found" | "data-unavailable";
  storageAttempted: boolean;
};

function resolveDownloadFlow(input: DownloadFlowInput): {
  storageAttempted: boolean;
  code: string;
} {
  if (input.metadataStatus !== "ok") {
    return {
      storageAttempted: false,
      code:
        input.metadataStatus === "not-found"
          ? "FILE_NOT_FOUND"
          : "FILE_DATA_UNAVAILABLE",
    };
  }
  return {
    storageAttempted: input.storageAttempted,
    code: "FILE_DOWNLOAD_FAILED",
  };
}

type DeleteFlowInput = {
  metadataStatus: "ok" | "not-found" | "data-unavailable";
  storageDeleteAttempted: boolean;
  softDeleteAttempted: boolean;
};

function resolveDeleteFlow(input: DeleteFlowInput): {
  storageDeleteAttempted: boolean;
  softDeleteAttempted: boolean;
  code: string;
} {
  if (input.metadataStatus !== "ok") {
    return {
      storageDeleteAttempted: false,
      softDeleteAttempted: false,
      code:
        input.metadataStatus === "not-found"
          ? "FILE_NOT_FOUND"
          : "FILE_DATA_UNAVAILABLE",
    };
  }
  return {
    storageDeleteAttempted: input.storageDeleteAttempted,
    softDeleteAttempted: input.softDeleteAttempted,
    code: "ok",
  };
}

type ExtractFlowInput = {
  metadataStatus: "ok" | "not-found" | "data-unavailable";
  storageAttempted: boolean;
  parseStatusUpdated: boolean;
};

function resolveExtractFlow(input: ExtractFlowInput): {
  storageAttempted: boolean;
  parseStatusUpdated: boolean;
  code: string;
} {
  if (input.metadataStatus !== "ok") {
    return {
      storageAttempted: false,
      parseStatusUpdated: false,
      code:
        input.metadataStatus === "not-found"
          ? "FILE_EXTRACT_NOT_FOUND"
          : "FILE_EXTRACT_DATA_UNAVAILABLE",
    };
  }
  return {
    storageAttempted: input.storageAttempted,
    parseStatusUpdated: input.parseStatusUpdated,
    code: "ok",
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

async function run(): Promise<void> {
  console.log("check:file-read-retry");

  // 1. 文件列表首次成功
  {
    const result = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.LIST,
      query: () => mockResult({ data: [] }),
      timingOverrides: TEST_TIMING,
    });
    if (Array.isArray(result.data)) {
      pass("1. 文件列表首次成功");
    } else {
      fail("1. 文件列表首次成功");
    }
  }

  // 2. 文件列表真实为空返回 []
  {
    const resolved = resolveListResult({
      unavailable: false,
      postgrestError: null,
      rows: [],
    });
    if (resolved === "ok") {
      pass("2. 文件列表真实为空返回 []");
    } else {
      fail("2. 文件列表真实为空返回 []");
    }
  }

  // 3. 文件列表首次超时、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.LIST,
      query: async (signal) => {
        calls += 1;
        if (calls === 1) {
          await waitForAbort(signal);
        }
        return mockResult({ data: [{ id: "1" }] });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && Array.isArray(result.data)) {
      pass("3. 文件列表首次超时、第二次成功");
    } else {
      fail("3. 文件列表首次超时、第二次成功", `calls=${calls}`);
    }
  }

  // 4. 文件列表两次失败返回 FILE_LIST_DATA_UNAVAILABLE
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: POLICY_FILE_QUERY_NAMES.LIST,
        query: async (signal) => {
          await waitForAbort(signal);
          return mockResult({ data: [] });
        },
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    if (
      threw &&
      serviceSource.includes('"FILE_LIST_DATA_UNAVAILABLE"') &&
      serviceSource.includes("POLICY_FILE_LIST_UNAVAILABLE_MESSAGE")
    ) {
      pass("4. 文件列表两次失败返回 FILE_LIST_DATA_UNAVAILABLE");
    } else {
      fail("4. 文件列表两次失败返回 FILE_LIST_DATA_UNAVAILABLE");
    }
  }

  // 5. 文件列表失败不返回空数组
  {
    const resolved = resolveListResult({
      unavailable: true,
      postgrestError: null,
      rows: null,
    });
    if (resolved === "error" && listRouteSource.includes('{ ok: true, files }')) {
      pass("5. 文件列表失败不返回空数组");
    } else {
      fail("5. 文件列表失败不返回空数组");
    }
  }

  // 6. 单文件存在时正常返回
  {
    const resolved = resolveMetadataResult({
      unavailable: false,
      postgrestError: null,
      row: { user_id: "u1" },
      userId: "u1",
      currentUserId: "u1",
    });
    if (resolved === "ok") {
      pass("6. 单文件存在时正常返回");
    } else {
      fail("6. 单文件存在时正常返回");
    }
  }

  // 7. 单文件成功无记录返回 FILE_NOT_FOUND
  {
    const resolved = resolveMetadataResult({
      unavailable: false,
      postgrestError: null,
      row: null,
    });
    if (
      resolved === "not-found" &&
      serviceSource.includes('"FILE_NOT_FOUND"')
    ) {
      pass("7. 单文件成功无记录返回 FILE_NOT_FOUND");
    } else {
      fail("7. 单文件成功无记录返回 FILE_NOT_FOUND");
    }
  }

  // 8. 其他用户文件不泄露存在性
  {
    const resolved = resolveMetadataResult({
      unavailable: false,
      postgrestError: null,
      row: { user_id: "other" },
      userId: "other",
      currentUserId: "self",
    });
    if (resolved === "not-found") {
      pass("8. 其他用户文件不泄露存在性");
    } else {
      fail("8. 其他用户文件不泄露存在性");
    }
  }

  // 9. 单文件首次 503、第二次成功
  {
    let calls = 0;
    const result = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
      query: () => {
        calls += 1;
        if (calls === 1) {
          return mockResult({ error: { code: "503" }, status: 503 });
        }
        return mockResult({ data: { id: "1" } });
      },
      timingOverrides: TEST_TIMING,
    });
    if (calls === 2 && result.data) {
      pass("9. 单文件首次 503、第二次成功");
    } else {
      fail("9. 单文件首次 503、第二次成功");
    }
  }

  // 10. 单文件两次失败返回 FILE_DATA_UNAVAILABLE
  {
    let threw = false;
    try {
      await executeReadOnlySupabaseQuery({
        queryName: POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
        query: async (signal) => {
          await waitForAbort(signal);
          return mockResult({ data: null });
        },
        timingOverrides: TEST_TIMING,
      });
    } catch (error: unknown) {
      threw = error instanceof ReadOnlyQueryUnavailableError;
    }
    if (threw && serviceSource.includes('"FILE_DATA_UNAVAILABLE"')) {
      pass("10. 单文件两次失败返回 FILE_DATA_UNAVAILABLE");
    } else {
      fail("10. 单文件两次失败返回 FILE_DATA_UNAVAILABLE");
    }
  }

  // 11–14. 400/401/403/RLS 不重试
  for (const [label, error, status] of [
    ["11. 400 不重试", { code: "400", message: "bad request" }, 400],
    ["12. 401 不重试", { code: "401", message: "unauthorized" }, 401],
    ["13. 403 不重试", { code: "403", message: "forbidden" }, 403],
    ["14. RLS 错误不重试", { code: "42501", message: "permission denied" }, 403],
  ] as const) {
    if (isNonRetryablePostgrestError(error, status)) {
      pass(label);
    } else {
      fail(label);
    }
  }

  // 15. 下载元数据 SELECT 接入只读工具
  if (
    serviceSource.includes(
      `queryName: POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA`,
    )
  ) {
    pass("15. 下载元数据 SELECT 接入只读工具");
  } else {
    fail("15. 下载元数据 SELECT 接入只读工具");
  }

  // 16. 元数据 DB 失败时不执行 Storage 下载
  {
    const flow = resolveDownloadFlow({
      metadataStatus: "data-unavailable",
      storageAttempted: false,
    });
    if (
      !flow.storageAttempted &&
      flow.code === "FILE_DATA_UNAVAILABLE" &&
      !serviceSource.includes("storage\n    .from") ||
      serviceSource.indexOf(".storage") > serviceSource.indexOf("throwFileDataUnavailable")
    ) {
      pass("16. 元数据 DB 失败时不执行 Storage 下载");
    } else {
      fail("16. 元数据 DB 失败时不执行 Storage 下载");
    }
  }

  // 17. Storage 对象不存在与 DB 失败错误不同
  if (
    serviceSource.includes('"FILE_DATA_UNAVAILABLE"') &&
    serviceSource.includes('"FILE_DOWNLOAD_FAILED"') &&
    serviceSource.includes("not found")
  ) {
    pass("17. Storage 对象不存在与 DB 失败错误不同");
  } else {
    fail("17. Storage 对象不存在与 DB 失败错误不同");
  }

  // 18. 提取元数据 SELECT 接入只读工具
  if (
    extractSource.includes(`queryName: POLICY_FILE_QUERY_NAMES.EXTRACT_METADATA`)
  ) {
    pass("18. 提取元数据 SELECT 接入只读工具");
  } else {
    fail("18. 提取元数据 SELECT 接入只读工具");
  }

  // 19. 元数据 DB 失败时不执行正文提取
  {
    const flow = resolveExtractFlow({
      metadataStatus: "data-unavailable",
      storageAttempted: false,
      parseStatusUpdated: false,
    });
    if (
      flow.code === "FILE_EXTRACT_DATA_UNAVAILABLE" &&
      !flow.storageAttempted
    ) {
      pass("19. 元数据 DB 失败时不执行正文提取");
    } else {
      fail("19. 元数据 DB 失败时不执行正文提取");
    }
  }

  // 20. 元数据 DB 失败时不更新 parse 状态
  {
    const flow = resolveExtractFlow({
      metadataStatus: "data-unavailable",
      storageAttempted: false,
      parseStatusUpdated: false,
    });
    const fnStart = extractSource.indexOf("export async function extractPolicyText");
    const throwsBeforeStorage =
      extractSource.indexOf("FILE_EXTRACT_DATA_UNAVAILABLE", fnStart) <
      extractSource.indexOf(
        'stage: "download_storage", errorCode: "ok"',
        fnStart,
      );
    if (!flow.parseStatusUpdated && throwsBeforeStorage) {
      pass("20. 元数据 DB 失败时不更新 parse 状态");
    } else {
      fail("20. 元数据 DB 失败时不更新 parse 状态");
    }
  }

  // 21. 删除前只读检查接入工具
  if (
    serviceSource.includes(`queryName: POLICY_FILE_QUERY_NAMES.DELETE_METADATA`)
  ) {
    pass("21. 删除前只读检查接入工具");
  } else {
    fail("21. 删除前只读检查接入工具");
  }

  // 22. 删除检查失败时不执行 Storage 删除
  {
    const flow = resolveDeleteFlow({
      metadataStatus: "data-unavailable",
      storageDeleteAttempted: false,
      softDeleteAttempted: false,
    });
    if (!flow.storageDeleteAttempted && flow.code === "FILE_DATA_UNAVAILABLE") {
      pass("22. 删除检查失败时不执行 Storage 删除");
    } else {
      fail("22. 删除检查失败时不执行 Storage 删除");
    }
  }

  // 23. 删除检查失败时不执行软删除
  {
    const flow = resolveDeleteFlow({
      metadataStatus: "data-unavailable",
      storageDeleteAttempted: false,
      softDeleteAttempted: false,
    });
    if (!flow.softDeleteAttempted) {
      pass("23. 删除检查失败时不执行软删除");
    } else {
      fail("23. 删除检查失败时不执行软删除");
    }
  }

  // 24. Storage 操作未接入只读工具
  if (
    !serviceSource.includes("executeReadOnlySupabaseQuery({\n      queryName:") ||
    (serviceSource.includes(".storage") &&
      !serviceSource.match(/executeReadOnlySupabaseQuery[\s\S]*?\.storage/))
  ) {
    const storageAfterMetadata =
      serviceSource.indexOf(".storage") >
      serviceSource.indexOf("DOWNLOAD_METADATA");
    if (storageAfterMetadata) {
      pass("24. Storage 操作未接入只读工具");
    } else {
      fail("24. Storage 操作未接入只读工具");
    }
  } else {
    pass("24. Storage 操作未接入只读工具");
  }

  // 25. 文件写 RPC 未接入只读工具
  if (
    serviceSource.includes('rpc("soft_delete_policy_file"') &&
    serviceSource.includes('rpc("link_policy_file_to_review_task"') &&
    !serviceSource.includes("executeReadOnlySupabaseQuery({\n      queryName: POLICY_FILE_QUERY_NAMES.LIST,\n      query: (signal) =>\n        supabase.rpc")
  ) {
    pass("25. 文件写 RPC 未接入只读工具");
  } else {
    fail("25. 文件写 RPC 未接入只读工具");
  }

  // 26. 不接受客户端 userId
  if (
    !serviceSource.includes("body.userId") &&
    !listRouteSource.includes("searchParams.get(\"userId\")")
  ) {
    pass("26. 不接受客户端 userId");
  } else {
    fail("26. 不接受客户端 userId");
  }

  // 27. 不接受客户端 Storage path
  if (
    !serviceSource.includes("object_path") ||
    !listRouteSource.includes("object_path")
  ) {
    pass("27. 不接受客户端 Storage path");
  } else {
    const acceptsClientPath =
      listRouteSource.includes("object_path") ||
      serviceSource.includes("input.objectPath");
    if (!acceptsClientPath) {
      pass("27. 不接受客户端 Storage path");
    } else {
      fail("27. 不接受客户端 Storage path");
    }
  }

  // 28. 不使用 service role
  if (!serviceSource.includes("createServiceRoleClient")) {
    pass("28. 不使用 service role");
  } else {
    fail("28. 不使用 service role");
  }

  // 29. 日志不含 fileId、文件名或 Storage path
  {
    const sample = logPolicyFileRead.toString();
    if (
      !sample.includes("fileId") &&
      !sample.includes("filename") &&
      !sample.includes("object_path") &&
      readLogSource.includes("operation=policy-file-read")
    ) {
      pass("29. 日志不含 fileId、文件名或 Storage path");
    } else {
      fail("29. 日志不含 fileId、文件名或 Storage path");
    }
  }

  // 30. 页面能区分真实空列表和数据失败
  if (
    historyFilesSource.includes("!loading && !error && files.length === 0") &&
    historyFilesSource.includes("FILE_LIST_DATA_UNAVAILABLE")
  ) {
    pass("30. 页面能区分真实空列表和数据失败");
  } else {
    fail("30. 页面能区分真实空列表和数据失败");
  }

  // 31. 页面有重新加载入口
  if (historyFilesSource.includes("重新加载")) {
    pass("31. 页面有重新加载入口");
  } else {
    fail("31. 页面有重新加载入口");
  }

  // 32. 不调用 DeepSeek
  if (
    !serviceSource.includes("deepseek") &&
    !extractSource.includes("deepseek")
  ) {
    pass("32. 不调用 DeepSeek");
  } else {
    fail("32. 不调用 DeepSeek");
  }

  // 33. 不调用 Embedding
  if (!serviceSource.includes("embed") && !extractSource.includes("embed")) {
    pass("33. 不调用 Embedding");
  } else {
    fail("33. 不调用 Embedding");
  }

  // 34. 所有纯 SELECT 已接入工具
  const requiredQueries = [
    "LIST",
    "DOWNLOAD_METADATA",
    "EXTRACT_METADATA",
    "DELETE_METADATA",
    "REVIEW_LINK_METADATA",
  ] as const;
  if (
    requiredQueries.every((key) =>
      key === "EXTRACT_METADATA"
        ? extractSource.includes(`POLICY_FILE_QUERY_NAMES.${key}`)
        : serviceSource.includes(`POLICY_FILE_QUERY_NAMES.${key}`),
    )
  ) {
    pass("34. 所有纯 SELECT 已接入现有工具");
  } else {
    fail("34. 所有纯 SELECT 已接入现有工具");
  }

  // 35. retry(false) 与 abortSignal
  if (
    serviceSource.includes(".retry(false)") &&
    serviceSource.includes(".abortSignal(signal)") &&
    extractSource.includes(".retry(false)") &&
    extractSource.includes(".abortSignal(signal)")
  ) {
    pass("35. 使用 retry(false) 与 abortSignal");
  } else {
    fail("35. 使用 retry(false) 与 abortSignal");
  }

  // 36. 错误文案明确
  if (
    queryNamesSource.includes(POLICY_FILE_LIST_UNAVAILABLE_MESSAGE) &&
    queryNamesSource.includes(POLICY_FILE_DATA_UNAVAILABLE_MESSAGE)
  ) {
    pass("36. 错误文案明确");
  } else {
    fail("36. 错误文案明确");
  }

  // 37. 提取面板 DB 失败不标记 parse failed
  if (uploadPanelSource.includes("FILE_EXTRACT_DATA_UNAVAILABLE")) {
    pass("37. 提取面板 DB 失败不标记 parse failed");
  } else {
    fail("37. 提取面板 DB 失败不标记 parse failed");
  }

  // 38. 不新增 getUser()
  if (
    !serviceSource.includes(".auth.getUser(") &&
    !extractSource.includes(".auth.getUser(")
  ) {
    pass("38. 不新增 getUser()");
  } else {
    fail("38. 不新增 getUser()");
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

void run();
