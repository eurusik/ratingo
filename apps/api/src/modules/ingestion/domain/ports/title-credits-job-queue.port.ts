export interface ITitleCreditsJobQueuePort {
  enqueueBackfillRefreshes(mediaItemIds: readonly string[]): Promise<void>;
  scheduleBackfill(): Promise<void>;
}

export const TITLE_CREDITS_JOB_QUEUE_PORT = Symbol('TITLE_CREDITS_JOB_QUEUE_PORT');
