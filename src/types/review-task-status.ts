export type ActiveReviewTaskStatus = "draft" | "processing";

export type ReviewTaskPollStatus =
  | ActiveReviewTaskStatus
  | "completed"
  | "failed";

export type ActiveReviewTaskSnapshot = {
  taskId: string;
  taskCode: string;
  status: ActiveReviewTaskStatus;
  createdAt: string;
  updatedAt: string;
};

export type ReviewTaskStatusPayload = {
  ok: true;
  taskId: string;
  status: ReviewTaskPollStatus;
  errorCode?: string;
  resultAvailable: boolean;
  updatedAt: string;
  resultUrl?: string;
};

export type ReviewTaskStatusErrorPayload = {
  ok: false;
  code:
    | "REVIEW_TASK_STATUS_UNAUTHENTICATED"
    | "REVIEW_TASK_STATUS_NOT_FOUND"
    | "REVIEW_STATUS_DATA_UNAVAILABLE";
  message: string;
};

export type ReviewTaskStatusResponse =
  | ReviewTaskStatusPayload
  | ReviewTaskStatusErrorPayload;
