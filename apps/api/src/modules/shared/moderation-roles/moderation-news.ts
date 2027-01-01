export const MODERATION_NEWS_SINCE = new Date('2027-01-01T13:44:00Z');

export function hasUnseenModerationNews(welcomeSeenAt: Date | null): boolean {
  return welcomeSeenAt !== null && welcomeSeenAt < MODERATION_NEWS_SINCE;
}
