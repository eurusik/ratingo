export function importedWatchTimeMs(
  sourceWatchedMs: number | null,
  airDateMs: number | null,
  nowMs: number,
): number | null {
  if (sourceWatchedMs === null) return null;
  const notBeforeAiring =
    airDateMs === null ? sourceWatchedMs : Math.max(sourceWatchedMs, airDateMs);
  return Math.min(notBeforeAiring, nowMs);
}
