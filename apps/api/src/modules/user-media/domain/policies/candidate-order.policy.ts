const YEAR_TOLERANCE = 1;

export function yearMatchesFirst<T extends { year: number | null }>(
  candidates: readonly T[],
  year: number | null,
): T[] {
  if (year === null) return [...candidates];
  const matches = (candidate: T): boolean =>
    candidate.year !== null && Math.abs(candidate.year - year) <= YEAR_TOLERANCE;
  return [...candidates.filter(matches), ...candidates.filter((candidate) => !matches(candidate))];
}
