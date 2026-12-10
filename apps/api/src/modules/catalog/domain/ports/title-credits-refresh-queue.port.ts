export interface ITitleCreditsRefreshQueuePort {
  enqueueOnView(mediaItemId: string): Promise<void>;
}

export const TITLE_CREDITS_REFRESH_QUEUE_PORT = Symbol('TITLE_CREDITS_REFRESH_QUEUE_PORT');
