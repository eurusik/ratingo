export function hasEpisodeAired(airedFromMs: number | null, nowMs: number): boolean {
  return airedFromMs !== null && airedFromMs <= nowMs;
}
