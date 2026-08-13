/** 孤立审查任务判定阈值（分钟）。须与 migration 015 中 RPC 固定 interval 保持一致。 */
export const STALE_REVIEW_TASK_THRESHOLD_MINUTES = 15;

export const STALE_REVIEW_TASK_THRESHOLD_MS =
  STALE_REVIEW_TASK_THRESHOLD_MINUTES * 60 * 1000;
