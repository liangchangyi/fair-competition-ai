"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import {
  signInAction,
  signUpAction,
  type AuthActionResult,
} from "@/app/login/actions";
import { AuthMessage } from "@/components/auth/auth-message";

const initialState: AuthActionResult = {
  ok: false,
  code: "",
  message: "",
  retryable: false,
  severity: "error",
};

type AuthMode = "login" | "register";

export function AuthForm() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [loginState, loginAction, loginPending] = useActionState(
    signInAction,
    initialState,
  );
  const [registerState, registerAction, registerPending] = useActionState(
    signUpAction,
    initialState,
  );
  const submitLockRef = useRef(false);

  const pending = mode === "login" ? loginPending : registerPending;
  const state = mode === "login" ? loginState : registerState;
  const action = mode === "login" ? loginAction : registerAction;

  useEffect(() => {
    if (!pending) {
      submitLockRef.current = false;
    }
  }, [pending]);

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    if (pending || submitLockRef.current) {
      event.preventDefault();
      return;
    }
    submitLockRef.current = true;
  }

  const messageSeverity = state.ok
    ? (state.severity ?? "success")
    : state.severity;

  return (
    <div className="w-full max-w-md rounded-sm border border-border bg-surface px-6 py-7 shadow-sm">
      <div className="mb-6">
        <h1 className="font-serif text-2xl font-semibold tracking-wide text-accent">
          {mode === "login" ? "登录" : "注册"}
        </h1>
        <p className="mt-2 text-sm leading-7 text-muted">
          使用邮箱密码进入公平竞争审查AI研究辅助系统
        </p>
      </div>

      <div className="mb-5 flex gap-2">
        <button
          type="button"
          onClick={() => setMode("login")}
          disabled={pending}
          className={[
            "flex-1 rounded-sm px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60",
            mode === "login"
              ? "bg-accent text-white"
              : "border border-border bg-background text-foreground",
          ].join(" ")}
        >
          登录
        </button>
        <button
          type="button"
          onClick={() => setMode("register")}
          disabled={pending}
          className={[
            "flex-1 rounded-sm px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60",
            mode === "register"
              ? "bg-accent text-white"
              : "border border-border bg-background text-foreground",
          ].join(" ")}
        >
          注册
        </button>
      </div>

      <form action={action} onSubmit={handleFormSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="text-xs font-medium tracking-wide text-foreground"
          >
            邮箱
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={pending}
            className="mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="text-xs font-medium tracking-wide text-foreground"
          >
            密码
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            required
            minLength={8}
            disabled={pending}
            className="mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          />
          <p className="mt-1.5 text-xs text-muted">密码至少8位</p>
        </div>

        {state.message ? (
          <AuthMessage
            message={state.message}
            severity={messageSeverity}
            retryable={!state.ok ? state.retryable : false}
          />
        ) : null}

        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex h-11 w-full items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-[#d9e0e8] disabled:text-muted"
        >
          {pending
            ? "处理中…"
            : mode === "login"
              ? "登录"
              : "注册"}
        </button>
      </form>
    </div>
  );
}
