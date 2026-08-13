import { NextResponse } from "next/server";
import { getDeepSeekConfig } from "@/lib/deepseek/config";
import { generateText } from "@/lib/deepseek/generate-text";
import {
  DeepSeekServiceError,
  buildDeepSeekHealthFailureResponse,
  logDeepSeekHealthFailure,
  toDeepSeekServiceError,
} from "@/lib/deepseek/errors";
import { createClient } from "@/lib/supabase/server";
import type { DeepSeekHealthResult } from "@/types/deepseek";

const HEALTH_SYSTEM_PROMPT = "你是系统连接检查助手，只返回指定文本。";
const HEALTH_USER_PROMPT = "请只返回：连接成功";

export async function GET(): Promise<NextResponse<DeepSeekHealthResult>> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json(
      {
        connected: false,
        code: "MODEL_CHECK_UNAUTHENTICATED",
        message: "登录状态已失效，请重新登录",
      },
      { status: 401 },
    );
  }

  try {
    const result = await generateText({
      systemPrompt: HEALTH_SYSTEM_PROMPT,
      userPrompt: HEALTH_USER_PROMPT,
      maxTokens: 20,
    });

    if (!result.text.trim()) {
      throw new DeepSeekServiceError({
        code: "DEEPSEEK_INVALID_RESPONSE",
        message: "DeepSeek返回的数据结构不符合预期",
        status: 502,
        requestId: result.requestId ?? undefined,
      });
    }

    const config = getDeepSeekConfig();

    return NextResponse.json(
      {
        connected: true,
        provider: "DeepSeek",
        model: config.model,
        checkedAt: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    const serviceError = toDeepSeekServiceError(error);
    logDeepSeekHealthFailure(serviceError);
    const failure = buildDeepSeekHealthFailureResponse(serviceError);
    return NextResponse.json(failure, { status: serviceError.status });
  }
}
