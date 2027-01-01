import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SOURCE_ROOT = join(__dirname, '../..');
const TABLE = String.raw`(?:(?:schema\.)?(?:episodes|mediaItems|movies)\b|"?(?:episodes|media_items|movies)\b)`;
const WRITES = new RegExp(
  [
    String.raw`\.(?:insert|update)\(\s*${TABLE}`,
    String.raw`(?:update|insert\s+into)\s+(?:only\s+)?(?:\$\{\s*)?${TABLE}`,
  ].join('|'),
  'i',
);

const THROUGH_THE_GUARD = [
  'modules/catalog/infrastructure/queries/media-stub-upsert.query.ts',
  'modules/catalog/infrastructure/queries/media-upsert.query.ts',
  'modules/catalog/infrastructure/repositories/drizzle-movie.repository.ts',
  'modules/catalog/infrastructure/repositories/drizzle-show.repository.ts',
  'modules/ingestion/infrastructure/repositories/english-titles.repository.ts',
  'modules/ingestion/infrastructure/repositories/episode-details-backfill.repository.ts',
];
const THE_GUARD = [
  'modules/fixes/infrastructure/stores/catalog-texts.store.ts',
  'modules/fixes/infrastructure/stores/stills.store.ts',
  'modules/fixes/infrastructure/stores/trailers.store.ts',
];
const WITHOUT_EDITABLE_FIELDS = [
  'modules/catalog/infrastructure/queries/renumber-episodes.query.ts',
  'modules/catalog/infrastructure/repositories/drizzle-media.repository.ts',
  'modules/catalog/infrastructure/repositories/drizzle-title-stills.repository.ts',
  'modules/ingestion/infrastructure/repositories/episode-original-titles.repository.ts',
  'modules/ingestion/infrastructure/repositories/imdb-backfill.repository.ts',
  'modules/ingestion/infrastructure/repositories/supplemental-ratings-backfill.repository.ts',
];

function findWriters(): string[] {
  return readdirSync(SOURCE_ROOT, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /(?<!\.spec|\.testing)\.ts$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => WRITES.test(readFileSync(path, 'utf8')))
    .map((path) => relative(SOURCE_ROOT, path))
    .sort();
}

describe('code that writes titles, movies and episodes', () => {
  it('is listed here, so a new writer is not missed: send its editable fields through SOURCE_WRITES_PORT', () => {
    expect(findWriters()).toEqual(
      [...THROUGH_THE_GUARD, ...THE_GUARD, ...WITHOUT_EDITABLE_FIELDS].sort(),
    );
  });

  it.each([
    'tx.update(schema.episodes)',
    'this.db.update(schema.movies)',
    'this.db\n.insert(\n  schema.mediaItems)',
    'sql`UPDATE ${schema.episodes} AS e`',
    'sql`update episodes set title = 1`',
    'sql`INSERT INTO "media_items" (id)`',
  ])('recognises %p', (code) => {
    expect(code).toMatch(WRITES);
  });

  it.each(['tx.update(schema.shows)', 'delete from episodes', '.update(schema.episodesRelations)'])(
    'does not take %p for a write',
    (code) => {
      expect(code).not.toMatch(WRITES);
    },
  );
});
