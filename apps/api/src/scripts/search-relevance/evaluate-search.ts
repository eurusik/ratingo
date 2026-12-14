import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import {
  type GoldenQuery,
  type QueryOutcome,
  scoreQuery,
  summarize,
  summarizeByGroup,
} from './relevance-metrics';

interface SearchItem {
  type: string;
  tmdbId: number;
}

interface SearchPayload {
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

function shownKeys(payload: SearchPayload): string[] {
  const items = payload.results ?? [...(payload.local ?? []), ...(payload.tmdb ?? [])];
  return items.map((item) => `${item.type}:${item.tmdbId}`);
}

async function search(baseUrl: string, query: string): Promise<{ keys: string[]; ms: number }> {
  const url = `${baseUrl}/api/catalog/search?query=${encodeURIComponent(query)}`;
  const startedAt = performance.now();
  const response = await fetch(url);
  const ms = performance.now() - startedAt;
  if (!response.ok) throw new Error(`search "${query}" failed with HTTP ${response.status}`);
  const body = (await response.json()) as { data?: SearchPayload } & SearchPayload;
  return { keys: shownKeys(body.data ?? body), ms };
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
    const { keys, ms } = await search(values['base-url'], item.query);
    outcomes.push(scoreQuery(item, keys));
    latencies.push(ms);
  }
  const summary = summarize(outcomes);
  console.log(
    `cases ${summary.cases}  top1 ${percent(summary.top1)}  top3 ${percent(summary.top3)}  ` +
      `MRR@5 ${summary.mrrAt5.toFixed(MRR_DECIMALS)}  rows above target ${summary.rowsAboveTarget.toFixed(2)}  ` +
      `missing ${summary.missing}  p50 ${percentile(latencies, MEDIAN).toFixed(0)} ms  ` +
      `p95 ${percentile(latencies, P95).toFixed(0)} ms`,
  );
  for (const [group, groupSummary] of Object.entries(summarizeByGroup(outcomes))) {
    console.log(
      `  ${group.padEnd(GROUP_COLUMN)} ${percent(groupSummary.top1).padStart(SHARE_COLUMN)} of ${groupSummary.cases}`,
    );
  }
  printFailures(outcomes);
  if (values.out) writeFileSync(values.out, JSON.stringify({ summary, outcomes }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
