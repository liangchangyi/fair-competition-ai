import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function isEmailOtpType(value: string): value is EmailOtpType {
  return [
    "signup",
    "invite",
    "magiclink",
    "recovery",
    "email_change",
    "email",
  ].includes(value);
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");

  const redirectToError = () =>
    NextResponse.redirect(new URL("/auth/error", request.url));

  if (!tokenHash || !typeParam || !isEmailOtpType(typeParam)) {
    return redirectToError();
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type: typeParam,
      token_hash: tokenHash,
    });

    if (error) {
      return redirectToError();
    }

    // 成功后跳转首页，不在 URL 中保留敏感参数
    return NextResponse.redirect(new URL("/", request.url));
  } catch {
    return redirectToError();
  }
}
