export interface ITitleCreditsJobQueuePort {
  enqueueRefreshes(mediaItemIds: readonly string[]): Promise<void>;
}

export const TITLE_CREDITS_JOB_QUEUE_PORT = Symbol('TITLE_CREDITS_JOB_QUEUE_PORT');
