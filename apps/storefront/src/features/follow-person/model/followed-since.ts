export function formatFollowedSince(followedAt: string, locale: string, now = new Date()): string {
  const date = new Date(followedAt);
  const isThisYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(date);
}
