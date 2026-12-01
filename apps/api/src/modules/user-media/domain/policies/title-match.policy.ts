import { YEAR_SOURCE, type YearSource } from '../constants/import.constants';

export interface TitleCandidate {
  tmdbId: number;
  title: string | null;
  originalTitle: string | null;
  year: number | null;
}

const MAX_YEAR_DRIFT = 1;
const COMBINING_MARKS = /\p{M}/gu;
const NON_ALPHANUMERIC = /[^\p{L}\p{N}]+/gu;

export function normalizeTitle(title: string): string {
  return title
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(NON_ALPHANUMERIC, '');
}

function yearDrift(
  candidateYear: number,
  query: { year: number; yearSource?: YearSource },
): number | null {
  if (query.yearSource === YEAR_SOURCE.EPISODE) {
    const sincePremiere = query.year - candidateYear;
    return sincePremiere >= -MAX_YEAR_DRIFT ? Math.abs(sincePremiere) : null;
  }
  const drift = Math.abs(candidateYear - query.year);
  return drift <= MAX_YEAR_DRIFT ? drift : null;
}

export function pickTitleMatch(
  candidates: readonly TitleCandidate[],
  query: { title: string; year: number; yearSource?: YearSource },
): TitleCandidate | null {
  const wanted = normalizeTitle(query.title);
  if (!wanted) return null;

  let best: { candidate: TitleCandidate; drift: number } | null = null;
  for (const candidate of candidates) {
    if (candidate.year === null) continue;
    const drift = yearDrift(candidate.year, query);
    if (drift === null) continue;
    const titles = [candidate.title, candidate.originalTitle].filter((t): t is string => !!t);
    if (!titles.some((title) => normalizeTitle(title) === wanted)) continue;
    if (!best || drift < best.drift) best = { candidate, drift };
  }
  return best?.candidate ?? null;
}
