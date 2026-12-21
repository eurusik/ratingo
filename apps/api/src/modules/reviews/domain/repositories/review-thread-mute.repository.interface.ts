export const REVIEW_THREAD_MUTE_REPOSITORY = Symbol('REVIEW_THREAD_MUTE_REPOSITORY');

export interface IReviewThreadMuteRepository {
  mute(userId: string, reviewId: string): Promise<void>;

  unmute(userId: string, reviewId: string): Promise<void>;

  mutedReviewIds(userId: string, reviewIds: string[]): Promise<Set<string>>;
}
