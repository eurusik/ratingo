export interface GoldenQuery {
  query: string;
  first: string;
  top3?: string[];
  group: string;
}

export interface QueryOutcome {
  query: string;
  group: string;
  first: string;
  rankOfFirst: number | null;
  missingFromTop3: string[];
  shown: string[];
}

export interface RelevanceSummary {
  cases: number;
  top1: number;
  top3: number;
  mrrAt5: number;
  rowsAboveTarget: number;
  missing: number;
}

const MRR_DEPTH = 5;
const TOP3_DEPTH = 3;

export function scoreQuery(golden: GoldenQuery, shown: string[]): QueryOutcome {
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
  };
}

export function summarizeByGroup(outcomes: QueryOutcome[]): Record<string, RelevanceSummary> {
  const groups = new Map<string, QueryOutcome[]>();
  for (const outcome of outcomes) {
    groups.set(outcome.group, [...(groups.get(outcome.group) ?? []), outcome]);
  }
  return Object.fromEntries([...groups].map(([group, items]) => [group, summarize(items)]));
}
