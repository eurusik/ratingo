export function formatFollowedSince(
  followedAt: string,
  locale: string,
  now = new Date(),
): string | undefined {
  const date = new Date(followedAt);
  if (Number.isNaN(date.getTime())) return undefined;
  const isThisYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(date);
}
