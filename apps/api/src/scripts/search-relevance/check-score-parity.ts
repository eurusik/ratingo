import { type SQL, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as fc from 'fast-check';
import * as postgres from 'postgres';

import {
  type RankedTitle,
  relevanceScore,
  TitleMatchTier,
  titleMatchRelevance,
  TitleNameKind,
} from '@/modules/shared/title-search';

const SAMPLE_SIZE = 2000;
const TOLERANCE = 1e-9;

const EXPECTED_NAMES: Array<[string, string, string]> = [
  ['The Matrix', 'the matrix', 'matrix'],
  ['Die Hard', 'die hard', 'die hard'],
  ['Las Vegas', 'las vegas', 'las vegas'],
  ['As Good as It Gets', 'as good as it gets', 'as good as it gets'],
  [
    'Le Fabuleux Destin d’Amélie Poulain',
    'le fabuleux destin amelie poulain',
    'fabuleux destin amelie poulain',
  ],
  ['Твоє ім’я', 'твоє імя', 'твоє імя'],
  ['Straße', 'strasse', 'strasse'],
];

const rankedTitle: fc.Arbitrary<RankedTitle> = fc.record({
  match: fc.record({
    tier: fc.constantFrom(
      TitleMatchTier.EXACT,
      TitleMatchTier.PREFIX,
      TitleMatchTier.WORD_PREFIX,
      TitleMatchTier.SUBSTRING,
      TitleMatchTier.PROVIDER,
      TitleMatchTier.FUZZY,
    ),
    yearMatches: fc.boolean(),
    matchedWholeQuery: fc.boolean(),
    articleStripped: fc.boolean(),
    nameKind: fc.constantFrom(TitleNameKind.PRIMARY, TitleNameKind.ALTERNATIVE),
    hasExtraWords: fc.boolean(),
    similarity: fc.double({ min: 0, max: 1, noNaN: true }),
    matchedName: fc.constant(null),
  }),
  isInCatalog: fc.constant(true),
  voteCount: fc.nat({ max: 2_000_000 }),
  popularity: fc.double({ min: 0, max: 5000, noNaN: true }),
});

function valuesRow(item: RankedTitle, index: number): SQL {
  const { match } = item;
  return sql`(${index}::int, ${match.tier}::int, ${match.yearMatches}::boolean, ${match.matchedWholeQuery}::boolean, ${match.articleStripped}::boolean, ${match.nameKind}::int, ${match.hasExtraWords}::boolean, ${match.similarity}::float8, ${item.voteCount}::int, ${item.popularity}::float8)`;
}

async function checkScores(db: ReturnType<typeof drizzle>): Promise<number> {
  const items = fc.sample(rankedTitle, SAMPLE_SIZE);
  const relevance = titleMatchRelevance('m', sql.raw('m.vote_count'), sql.raw('m.popularity'));
  const rows = await db.execute<{ index: number; score: number }>(sql`
    SELECT m.index, ${relevance} AS score
    FROM (VALUES ${sql.join(items.map(valuesRow), sql`, `)})
      AS m(index, match_tier, year_matches, matched_whole_query, article_stripped, name_kind, has_extra_words, similarity, vote_count, popularity)
  `);
  let mismatches = 0;
  for (const row of rows) {
    const expected = relevanceScore(items[row.index]);
    if (Math.abs(Number(row.score) - expected) > TOLERANCE) {
      mismatches += 1;
      console.error(`score mismatch: sql ${row.score}, ts ${expected}`, items[row.index]);
    }
  }
  console.log(`scores: ${rows.length} compared, ${mismatches} mismatches`);
  return mismatches;
}

async function checkNames(db: ReturnType<typeof drizzle>): Promise<number> {
  let mismatches = 0;
  for (const [name, expectedNorm, expectedBare] of EXPECTED_NAMES) {
    const [row] = await db.execute<{ norm: string; bare: string }>(
      sql`SELECT title_norm(${name}) AS norm, title_bare(${name}) AS bare`,
    );
    if (row.norm !== expectedNorm || row.bare !== expectedBare) {
      mismatches += 1;
      console.error(`name mismatch for "${name}": got "${row.norm}" / "${row.bare}"`);
    }
  }
  console.log(`names: ${EXPECTED_NAMES.length} checked, ${mismatches} mismatches`);
  return mismatches;
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const client = postgres(url, { max: 1 });
  try {
    const db = drizzle(client);
    const mismatches = (await checkScores(db)) + (await checkNames(db));
    process.exitCode = mismatches === 0 ? 0 : 1;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
