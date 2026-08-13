import { NextResponse } from "next/server";
import { runEmbeddingHealthCheck } from "@/lib/embedding/health-check";
import { createClient } from "@/lib/supabase/server";
import type { EmbeddingHealthResult } from "@/types/embedding";

export async function GET(): Promise<NextResponse<EmbeddingHealthResult>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json(
      {
        connected: false,
        provider: "阿里云百炼",
        model: "text-embedding-v4",
        dimensions: 1024,
        code: "EMBEDDING_UNAUTHORIZED",
        message: "登录状态已失效，请重新登录",
        stage: "config",
        baseUrlMode: "unknown",
      },
      { status: 401 },
    );
  }

  const result = await runEmbeddingHealthCheck();

  if (result.connected) {
    return NextResponse.json(result, { status: 200 });
  }

  const status = result.providerStatus ?? 503;
  return NextResponse.json(result, { status });
}
