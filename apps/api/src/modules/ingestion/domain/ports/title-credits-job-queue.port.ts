export interface ITitleCreditsJobQueuePort {
  enqueueRefreshes(mediaItemIds: readonly string[]): Promise<void>;
  countPendingRefreshes(): Promise<number>;
}

export const TITLE_CREDITS_JOB_QUEUE_PORT = Symbol('TITLE_CREDITS_JOB_QUEUE_PORT');
