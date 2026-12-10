export function buildTmdbUrl(base: string, query: Record<string, string>): string {
  const url = new URL(base);
  Object.entries(query).forEach(([key, value]) => url.searchParams.append(key, value));
  return url.toString();
}
