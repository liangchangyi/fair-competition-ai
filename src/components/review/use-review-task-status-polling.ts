"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getReviewErrorDisplayMessage } from "@/lib/review/map-review-external-errors";
import {
  mapReviewTaskStatusPollResponse,
  REVIEW_TASK_STATUS_POLL_RETRY_NOTICE,
} from "@/lib/review/map-review-task-status-poll-response";
import {
  isActiveReviewTaskStatus,
  isTerminalReviewTaskStatus,
  nextReviewTaskPollIntervalMs,
} from "@/lib/review/review-task-polling-config";
import type {
  ReviewTaskPollStatus,
  ReviewTaskStatusResponse,
} from "@/types/review-task-status";

export type ReviewTaskPollingViewState = {
  status: ReviewTaskPollStatus | null;
  updatedAt: string | null;
  errorCode: string | null;
  resultUrl: string | null;
  pollRetryNotice: string | null;
  authNotice: string | null;
  terminalMessage: string | null;
  terminalErrorMessage: string | null;
};

const POLL_RETRY_NOTICE = REVIEW_TASK_STATUS_POLL_RETRY_NOTICE;
const COMPLETED_MESSAGE = "初步审查已完成。";

function buildTerminalMessages(payload: Extract<ReviewTaskStatusResponse, { ok: true }>): {
  terminalMessage: string | null;
  terminalErrorMessage: string | null;
} {
  if (payload.status === "completed") {
    return {
      terminalMessage: COMPLETED_MESSAGE,
      terminalErrorMessage: null,
    };
  }
  if (payload.status === "failed") {
    const code = payload.errorCode ?? "REVIEW_UNKNOWN_ERROR";
    return {
      terminalMessage: null,
      terminalErrorMessage: getReviewErrorDisplayMessage({
        code,
        fallbackMessage: "审查未成功完成，请稍后重试。",
      }),
    };
  }
  return {
    terminalMessage: null,
    terminalErrorMessage: null,
  };
}

export function useReviewTaskStatusPolling(taskId: string | null): {
  state: ReviewTaskPollingViewState;
  polling: boolean;
  stopPolling: () => void;
  resetPolling: () => void;
} {
  const [state, setState] = useState<ReviewTaskPollingViewState>({
    status: null,
    updatedAt: null,
    errorCode: null,
    resultUrl: null,
    pollRetryNotice: null,
    authNotice: null,
    terminalMessage: null,
    terminalErrorMessage: null,
  });
  const stoppedRef = useRef(false);
  const inFlightRef = useRef(false);
  const failureCountRef = useRef(0);
  const timeoutRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopPolling = useCallback(() => {
    stoppedRef.current = true;
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const resetPolling = useCallback(() => {
    stoppedRef.current = false;
    failureCountRef.current = 0;
    setState({
      status: null,
      updatedAt: null,
      errorCode: null,
      resultUrl: null,
      pollRetryNotice: null,
      authNotice: null,
      terminalMessage: null,
      terminalErrorMessage: null,
    });
  }, []);

  const scheduleNext = useCallback(
    (delayMs: number, poll: () => void) => {
      if (stoppedRef.current) return;
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null;
        poll();
      }, delayMs);
    },
    [],
  );

  useEffect(() => {
    if (!taskId) {
      return;
    }

    stoppedRef.current = false;

    const pollOnce = async () => {
      if (stoppedRef.current || inFlightRef.current) {
        return;
      }

      if (typeof document !== "undefined" && document.hidden) {
        scheduleNext(nextReviewTaskPollIntervalMs(failureCountRef.current), pollOnce);
        return;
      }

      inFlightRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch(`/api/review/tasks/${taskId}/status`, {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        if (stoppedRef.current) {
          return;
        }

        const payload = (await response.json()) as ReviewTaskStatusResponse;
        const action = mapReviewTaskStatusPollResponse({
          httpStatus: response.status,
          payload,
        });

        if (action.kind === "stop_auth") {
          stopPolling();
          setState((current) => ({
            ...current,
            authNotice: action.authNotice,
            pollRetryNotice: null,
          }));
          return;
        }

        if (action.kind === "stop_access") {
          stopPolling();
          setState((current) => ({
            ...current,
            authNotice: action.authNotice,
            pollRetryNotice: null,
          }));
          return;
        }

        if (action.kind === "continue_retry") {
          failureCountRef.current += 1;
          setState((current) => ({
            ...current,
            pollRetryNotice: action.pollRetryNotice,
          }));
          scheduleNext(
            nextReviewTaskPollIntervalMs(failureCountRef.current),
            pollOnce,
          );
          return;
        }

        failureCountRef.current = 0;
        const terminal = buildTerminalMessages(action.payload);

        setState({
          status: action.payload.status,
          updatedAt: action.payload.updatedAt,
          errorCode: action.payload.errorCode ?? null,
          resultUrl: action.payload.resultUrl ?? null,
          pollRetryNotice: null,
          authNotice: null,
          terminalMessage: terminal.terminalMessage,
          terminalErrorMessage: terminal.terminalErrorMessage,
        });

        if (isTerminalReviewTaskStatus(action.payload.status)) {
          stopPolling();
          return;
        }

        if (isActiveReviewTaskStatus(action.payload.status)) {
          scheduleNext(
            nextReviewTaskPollIntervalMs(0),
            pollOnce,
          );
        }
      } catch (error: unknown) {
        if (stoppedRef.current) return;
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        failureCountRef.current += 1;
        setState((current) => ({
          ...current,
          pollRetryNotice: POLL_RETRY_NOTICE,
        }));
        scheduleNext(
          nextReviewTaskPollIntervalMs(failureCountRef.current),
          pollOnce,
        );
      } finally {
        inFlightRef.current = false;
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    };

    void pollOnce();

    const handleVisibility = () => {
      if (document.hidden || stoppedRef.current) {
        return;
      }
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (inFlightRef.current) {
        scheduleNext(500, pollOnce);
        return;
      }
      void pollOnce();
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      stopPolling();
    };
  }, [taskId, scheduleNext, stopPolling]);

  const polling = Boolean(
    taskId &&
      !state.authNotice &&
      (state.status === null ||
        state.status === "draft" ||
        state.status === "processing"),
  );

  return {
    state,
    polling,
    stopPolling,
    resetPolling,
  };
}
