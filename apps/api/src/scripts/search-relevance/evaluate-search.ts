import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import {
  type GoldenQuery,
  type QueryOutcome,
  scoreQuery,
  type ShownTitle,
  summarize,
  summarizeByGroup,
} from './relevance-metrics';

interface SearchItem {
  type: string;
  tmdbId: number;
  title: string;
  originalTitle?: string | null;
  matchedAlternativeTitle?: string | null;
}

interface SearchPayload {
  searchedAs?: string | null;
  results?: SearchItem[];
  local?: SearchItem[];
  tmdb?: SearchItem[];
}

const GOLDEN_PATH = join(__dirname, 'golden-queries.json');
const PERCENT = 100;
const MEDIAN = 0.5;
const P95 = 0.95;
const MRR_DECIMALS = 3;
const GROUP_COLUMN = 12;
const SHARE_COLUMN = 6;

function shownTitles(payload: SearchPayload): ShownTitle[] {
  const items = payload.results ?? [...(payload.local ?? []), ...(payload.tmdb ?? [])];
  return items.map((item) => ({
    key: `${item.type}:${item.tmdbId}`,
    names: [item.title, item.originalTitle ?? '', item.matchedAlternativeTitle ?? ''],
  }));
}

interface SearchRun {
  titles: ShownTitle[];
  searchedAs: string | null;
  ms: number;
}

async function search(baseUrl: string, query: string): Promise<SearchRun> {
  const url = `${baseUrl}/api/catalog/search?query=${encodeURIComponent(query)}`;
  const startedAt = performance.now();
  const response = await fetch(url);
  const ms = performance.now() - startedAt;
  if (!response.ok) throw new Error(`search "${query}" failed with HTTP ${response.status}`);
  const body = (await response.json()) as { data?: SearchPayload } & SearchPayload;
  const payload = body.data ?? body;
  return { titles: shownTitles(payload), searchedAs: payload.searchedAs ?? null, ms };
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ?? 0;
}

function percent(value: number): string {
  return `${(value * PERCENT).toFixed(1)}%`;
}

function printFailures(outcomes: QueryOutcome[]): void {
  for (const outcome of outcomes.filter((item) => item.rankOfFirst !== 1)) {
    const rank = outcome.rankOfFirst ?? 'missing';
    console.log(
      `  ${outcome.query} → want ${outcome.first} at ${rank}; got ${outcome.shown.join(', ')}`,
    );
  }
}

function printUnrelated(outcomes: QueryOutcome[]): void {
  const noisy = outcomes.filter((outcome) => outcome.unrelated.length > 0);
  console.log(`unrelated rows in the top five: ${noisy.length} queries`);
  for (const outcome of noisy) {
    console.log(`  ${outcome.query} → ${outcome.unrelated.join(', ')}`);
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'base-url': { type: 'string', default: 'http://localhost:3001' },
      out: { type: 'string' },
      only: { type: 'string' },
    },
  });
  const golden = JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as GoldenQuery[];
  const cases = values.only ? golden.filter((item) => item.group === values.only) : golden;
  const outcomes: QueryOutcome[] = [];
  const latencies: number[] = [];
  for (const item of cases) {
    const run = await search(values['base-url'], item.query);
    outcomes.push(scoreQuery(item, run.titles, run.searchedAs ?? item.query));
    latencies.push(run.ms);
  }
  const summary = summarize(outcomes);
  console.log(
    `cases ${summary.cases}  top1 ${percent(summary.top1)}  top3 ${percent(summary.top3)}  ` +
      `MRR@5 ${summary.mrrAt5.toFixed(MRR_DECIMALS)}  rows above target ${summary.rowsAboveTarget.toFixed(2)}  ` +
      `missing ${summary.missing}  unrelated@5 ${summary.unrelatedAt5.toFixed(2)}  p50 ${percentile(latencies, MEDIAN).toFixed(0)} ms  ` +
      `p95 ${percentile(latencies, P95).toFixed(0)} ms`,
  );
  for (const [group, groupSummary] of Object.entries(summarizeByGroup(outcomes))) {
    console.log(
      `  ${group.padEnd(GROUP_COLUMN)} ${percent(groupSummary.top1).padStart(SHARE_COLUMN)} of ${groupSummary.cases}`,
    );
  }
  printFailures(outcomes);
  printUnrelated(outcomes);
  if (values.out) writeFileSync(values.out, JSON.stringify({ summary, outcomes }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
