export interface GoldenQuery {
  query: string;
  first: string;
  top3?: string[];
  group: string;
}

export interface ShownTitle {
  key: string;
  names: string[];
}

export interface QueryOutcome {
  query: string;
  group: string;
  first: string;
  rankOfFirst: number | null;
  missingFromTop3: string[];
  shown: string[];
  unrelated: string[];
}

export interface RelevanceSummary {
  cases: number;
  top1: number;
  top3: number;
  mrrAt5: number;
  rowsAboveTarget: number;
  missing: number;
  unrelatedAt5: number;
}

const MRR_DEPTH = 5;
const TOP3_DEPTH = 3;
const WORD_STEM_LENGTH = 4;
const SHORTEST_WORD = 2;

function normalizeForCheck(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ґ/gu, 'г')
    .replace(/['’ʼ`´‘]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function queryStems(query: string): string[] {
  const words = normalizeForCheck(query.replace(/\s\d{4}$/u, ''))
    .split(' ')
    .filter((word) => word.length >= SHORTEST_WORD);
  return words.map((word) => word.slice(0, WORD_STEM_LENGTH));
}

export function unrelatedRows(query: string, shown: ShownTitle[]): string[] {
  const stems = queryStems(query);
  if (stems.length === 0) return [];
  return shown
    .slice(0, MRR_DEPTH)
    .filter((title) => {
      const names = normalizeForCheck(title.names.join(' '));
      return !stems.some((stem) => names.includes(stem));
    })
    .map((title) => title.key);
}

export function scoreQuery(
  golden: GoldenQuery,
  shownTitles: ShownTitle[],
  searchedAs: string = golden.query,
): QueryOutcome {
  const shown = shownTitles.map((title) => title.key);
  const index = shown.indexOf(golden.first);
  const topThree = shown.slice(0, TOP3_DEPTH);
  const expectedInTop3 = [golden.first, ...(golden.top3 ?? [])].slice(0, TOP3_DEPTH);
  return {
    query: golden.query,
    group: golden.group,
    first: golden.first,
    rankOfFirst: index === -1 ? null : index + 1,
    missingFromTop3: expectedInTop3.filter((key) => !topThree.includes(key)),
    shown: shown.slice(0, MRR_DEPTH),
    unrelated: unrelatedRows(searchedAs, shownTitles),
  };
}

function share(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}

export function summarize(outcomes: QueryOutcome[]): RelevanceSummary {
  const ranks = outcomes.map((outcome) => outcome.rankOfFirst);
  const reciprocal = ranks.map((rank) => (rank !== null && rank <= MRR_DEPTH ? 1 / rank : 0));
  const above = ranks.map((rank) => Math.min((rank ?? MRR_DEPTH + 1) - 1, MRR_DEPTH));
  return {
    cases: outcomes.length,
    top1: share(ranks.filter((rank) => rank === 1).length, outcomes.length),
    top3: share(
      outcomes.filter((outcome) => outcome.missingFromTop3.length === 0).length,
      outcomes.length,
    ),
    mrrAt5: share(
      reciprocal.reduce((sum, value) => sum + value, 0),
      outcomes.length,
    ),
    rowsAboveTarget: share(
      above.reduce((sum, value) => sum + value, 0),
      outcomes.length,
    ),
    missing: ranks.filter((rank) => rank === null).length,
    unrelatedAt5: share(
      outcomes.reduce((sum, outcome) => sum + outcome.unrelated.length, 0),
      outcomes.length,
    ),
  };
}

export function summarizeByGroup(outcomes: QueryOutcome[]): Record<string, RelevanceSummary> {
  const groups = new Map<string, QueryOutcome[]>();
  for (const outcome of outcomes) {
    groups.set(outcome.group, [...(groups.get(outcome.group) ?? []), outcome]);
  }
  return Object.fromEntries([...groups].map(([group, items]) => [group, summarize(items)]));
}
