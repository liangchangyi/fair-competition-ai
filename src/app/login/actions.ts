"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import {
  authLogStatusFromErrorCode,
  logAuthOperation,
} from "@/lib/auth/auth-operation-log";
import {
  AUTH_SIGN_UP_CONFIRMATION_REQUIRED,
  mapAuthOperationError,
  validateAuthSignInInput,
  validateAuthSignUpInput,
  type AuthOperationErrorView,
} from "@/lib/auth/map-auth-operation-error";
import { createClient } from "@/lib/supabase/server";

export type AuthActionResult =
  | {
      ok: true;
      code: string;
      message?: string;
      redirectTo?: string;
      severity?: "success" | "info";
    }
  | {
      ok: false;
      code: string;
      message: string;
      retryable: boolean;
      severity: "error" | "warning";
    };

function failureFromView(view: AuthOperationErrorView): AuthActionResult {
  const severity: "error" | "warning" =
    view.severity === "warning" ? "warning" : "error";

  return {
    ok: false,
    code: view.code,
    message: view.message,
    retryable: view.retryable,
    severity,
  };
}

export async function signInAction(
  _prevState: AuthActionResult | null,
  formData: FormData,
): Promise<AuthActionResult> {
  const started = performance.now();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const inputError = validateAuthSignInInput(email, password);
  if (inputError) {
    logAuthOperation({
      operation: "auth-sign-in",
      status: "invalid-input",
      errorCode: inputError.code,
      durationMs: Math.round(performance.now() - started),
    });
    return failureFromView(inputError);
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      const mapped = mapAuthOperationError(error, "sign-in");
      logAuthOperation({
        operation: "auth-sign-in",
        status: authLogStatusFromErrorCode(mapped.code),
        errorCode: mapped.code,
        durationMs: Math.round(performance.now() - started),
      });
      return failureFromView(mapped);
    }

    logAuthOperation({
      operation: "auth-sign-in",
      status: "success",
      durationMs: Math.round(performance.now() - started),
    });
    redirect("/");
  } catch (error: unknown) {
    if (
      error !== null &&
      typeof error === "object" &&
      "digest" in error &&
      String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    const mapped = mapAuthOperationError(error, "sign-in");
    logAuthOperation({
      operation: "auth-sign-in",
      status: authLogStatusFromErrorCode(mapped.code),
      errorCode: mapped.code,
      durationMs: Math.round(performance.now() - started),
    });
    return failureFromView(mapped);
  }
}

export async function signUpAction(
  _prevState: AuthActionResult | null,
  formData: FormData,
): Promise<AuthActionResult> {
  const started = performance.now();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const inputError = validateAuthSignUpInput(email, password);
  if (inputError) {
    logAuthOperation({
      operation: "auth-sign-up",
      status: "invalid-input",
      errorCode: inputError.code,
      durationMs: Math.round(performance.now() - started),
    });
    return failureFromView(inputError);
  }

  const headerStore = await headers();
  const origin =
    headerStore.get("origin") ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000";

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/confirm`,
      },
    });

    if (error) {
      const mapped = mapAuthOperationError(error, "sign-up");
      logAuthOperation({
        operation: "auth-sign-up",
        status: authLogStatusFromErrorCode(mapped.code),
        errorCode: mapped.code,
        durationMs: Math.round(performance.now() - started),
      });
      return failureFromView(mapped);
    }

    if (data.session) {
      logAuthOperation({
        operation: "auth-sign-up",
        status: "success",
        durationMs: Math.round(performance.now() - started),
      });
      redirect("/");
    }

    logAuthOperation({
      operation: "auth-sign-up",
      status: "success",
      durationMs: Math.round(performance.now() - started),
    });

    return {
      ok: true,
      code: AUTH_SIGN_UP_CONFIRMATION_REQUIRED.code,
      message: AUTH_SIGN_UP_CONFIRMATION_REQUIRED.message,
      severity: AUTH_SIGN_UP_CONFIRMATION_REQUIRED.severity,
    };
  } catch (error: unknown) {
    if (
      error !== null &&
      typeof error === "object" &&
      "digest" in error &&
      String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    const mapped = mapAuthOperationError(error, "sign-up");
    logAuthOperation({
      operation: "auth-sign-up",
      status: authLogStatusFromErrorCode(mapped.code),
      errorCode: mapped.code,
      durationMs: Math.round(performance.now() - started),
    });
    return failureFromView(mapped);
  }
}

export async function signOutAction(): Promise<void> {
  const started = performance.now();
  const supabase = await createClient();

  try {
    const { error } = await supabase.auth.signOut();

    if (error) {
      const mapped = mapAuthOperationError(error, "sign-out");
      logAuthOperation({
        operation: "auth-sign-out",
        status: authLogStatusFromErrorCode(mapped.code),
        errorCode: mapped.code,
        durationMs: Math.round(performance.now() - started),
      });
    } else {
      logAuthOperation({
        operation: "auth-sign-out",
        status: "success",
        durationMs: Math.round(performance.now() - started),
      });
    }
  } catch (error: unknown) {
    const mapped = mapAuthOperationError(error, "sign-out");
    logAuthOperation({
      operation: "auth-sign-out",
      status: authLogStatusFromErrorCode(mapped.code),
      errorCode: mapped.code,
      durationMs: Math.round(performance.now() - started),
    });
  }

  redirect("/login");
}
