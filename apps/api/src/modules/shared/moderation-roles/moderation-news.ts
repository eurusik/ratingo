export const MODERATION_NEWS_SINCE = new Date('2026-12-31T13:35:00Z');

export function hasUnseenModerationNews(welcomeSeenAt: Date | null): boolean {
  return welcomeSeenAt !== null && welcomeSeenAt < MODERATION_NEWS_SINCE;
}
