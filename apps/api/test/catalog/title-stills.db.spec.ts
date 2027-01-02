import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { DrizzleTitleStillsRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-title-stills.repository';
import { PostgresDocumentStore } from '@/modules/entity-docs/infrastructure/adapters/postgres-document-store.adapter';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const CHECKED_AT = new Date('2027-01-01T03:00:00.000Z');
const WIDE = { path: '/wide.jpg', width: 3840, height: 2160, episode: null };
const SMALL = {
  path: '/small.jpg',
  width: null,
  height: null,
  episode: { seasonNumber: 1, number: 2 },
};

interface TitleFacts {
  type?: MediaType;
  tmdbId?: number;
  checkedAt?: Date | null;
  trendingRank?: number | null;
  popularity?: number;
  status?: 'ready' | 'importing';
  deletedAt?: Date | null;
}

describeWithDatabase('title stills on a migrated database', () => {
  let client: postgres.Sql;
  let repository: DrizzleTitleStillsRepository;
  let titles: { mediaItemId: string; tmdbId: number; type: MediaType; slug: string }[];

  async function addTitle({
    type = MediaType.MOVIE,
    tmdbId = 900_000_000 + Math.floor(Math.random() * 1_000_000),
    checkedAt = null,
    trendingRank = null,
    popularity = 0,
    status = 'ready',
    deletedAt = null,
  }: TitleFacts = {}) {
    const mediaItemId = randomUUID();
    const slug = `stills-${mediaItemId}`;
    await client`insert into media_items
      (id, type, tmdb_id, title, slug, trending_rank, popularity, ingestion_status, deleted_at, stills_checked_at)
      values (${mediaItemId}, ${type}, ${tmdbId}, 'Stills', ${slug}, ${trendingRank}, ${popularity},
        ${status}, ${deletedAt?.toISOString() ?? null}::text::timestamp,
        ${checkedAt?.toISOString() ?? null}::text::timestamp)`;
    const title = { mediaItemId, tmdbId, type, slug };
    titles.push(title);
    return title;
  }

  const storedState = async (mediaItemId: string) => {
    const [row] = await client`select stills_checked_at, hidden_stills from media_items
      where id = ${mediaItemId}`;
    return { stillsCheckedAt: row.stills_checked_at, hiddenStills: row.hidden_stills };
  };

  const ownTitlesToCheck = async (checkedBefore: Date) => {
    const own = new Set(titles.map(({ mediaItemId }) => mediaItemId));
    const found = await repository.findTitlesToCheck(checkedBefore, 1_000_000);
    return found.map(({ mediaItemId }) => mediaItemId).filter((id) => own.has(id));
  };

  beforeAll(() => {
    Logger.overrideLogger(false);
    client = postgres(DATABASE_URL as string, { max: 2 });
    const db = drizzle(client, { schema });
    repository = new DrizzleTitleStillsRepository(db, new PostgresDocumentStore(db));
  });

  beforeEach(() => {
    titles = [];
  });

  afterEach(async () => {
    for (const { mediaItemId, tmdbId } of titles) {
      await client`delete from entity_docs where tmdb_id = ${tmdbId}`;
      await client`delete from media_items where id = ${mediaItemId}`;
    }
  });

  afterAll(() => client.end());

  it('returns what was saved, in the same order', async () => {
    const title = await addTitle();

    await repository.save(title, [WIDE, SMALL], CHECKED_AT);

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([
      WIDE,
      SMALL,
    ]);
    expect((await storedState(title.mediaItemId)).stillsCheckedAt).not.toBeNull();
  });

  it('keeps a movie and a show with the same TMDB number apart', async () => {
    const movie = await addTitle();
    const show = await addTitle({ type: MediaType.SHOW, tmdbId: movie.tmdbId });

    await repository.save(movie, [WIDE], CHECKED_AT);
    await repository.save(show, [SMALL], CHECKED_AT);

    await expect(repository.findVisibleBySlug(MediaType.MOVIE, movie.slug)).resolves.toEqual([
      WIDE,
    ]);
    await expect(repository.findVisibleBySlug(MediaType.SHOW, show.slug)).resolves.toEqual([SMALL]);
    await expect(repository.findVisibleBySlug(MediaType.SHOW, movie.slug)).resolves.toBeNull();
  });

  it('leaves out hidden stills, also after the next save', async () => {
    const title = await addTitle();
    await repository.save(title, [WIDE, SMALL], CHECKED_AT);
    await client`update media_items set hidden_stills = array['/wide.jpg'] where id = ${title.mediaItemId}`;

    await repository.save(title, [WIDE, SMALL], new Date(CHECKED_AT.getTime() + 1000));

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([SMALL]);
  });

  it('leaves out the pictures the page already shows as backdrops', async () => {
    const title = await addTitle();
    const phone = { ...WIDE, path: '/phone.jpg' };
    await repository.save(title, [WIDE, phone, SMALL], CHECKED_AT);

    await client`update media_items set backdrop_path = '/wide.jpg', mobile_backdrop_path = '/phone.jpg'
      where id = ${title.mediaItemId}`;

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([SMALL]);
  });

  it('keeps promo art of a movie in the document but never shows it', async () => {
    const title = await addTitle();
    const promo = { ...WIDE, path: '/promo.jpg', excluded: true as const };

    await repository.save(title, [promo, WIDE], CHECKED_AT);

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([WIDE]);
    await expect(repository.findChecked(title)).resolves.toEqual([promo, WIDE]);
  });

  it('does not show movie pictures that nobody checked for promo art', async () => {
    const title = await addTitle();
    await repository.save(title, [WIDE], CHECKED_AT);
    await client`update entity_docs set schema_version = 2 where tmdb_id = ${title.tmdbId}`;

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([]);

    await expect(ownTitlesToCheck(CHECKED_AT)).resolves.toEqual([title.mediaItemId]);
  });

  it('drops a list stored in the old form and asks for it again', async () => {
    const title = await addTitle({ type: MediaType.SHOW });
    await repository.save(title, [SMALL], CHECKED_AT);
    await client`update entity_docs set schema_version = 1 where tmdb_id = ${title.tmdbId}`;

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([]);

    await expect(ownTitlesToCheck(CHECKED_AT)).resolves.toEqual([title.mediaItemId]);
  });

  it('has an empty list for a title without stills and does not ask for it again', async () => {
    const title = await addTitle();

    await repository.save(title, [], CHECKED_AT);

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([]);
    await expect(ownTitlesToCheck(CHECKED_AT)).resolves.toEqual([]);
  });

  it('asks for the stills again when their document is gone', async () => {
    const title = await addTitle({ checkedAt: CHECKED_AT });

    await expect(repository.findVisibleBySlug(title.type, title.slug)).resolves.toEqual([]);

    expect((await storedState(title.mediaItemId)).stillsCheckedAt).toBeNull();
    await expect(ownTitlesToCheck(CHECKED_AT)).resolves.toEqual([title.mediaItemId]);
  });

  it('does not find a deleted title or one that is still being added', async () => {
    const deleted = await addTitle({ deletedAt: CHECKED_AT });
    const importing = await addTitle({ status: 'importing' });

    await expect(repository.findVisibleBySlug(deleted.type, deleted.slug)).resolves.toBeNull();
    await expect(repository.findVisibleBySlug(importing.type, importing.slug)).resolves.toBeNull();
    await expect(ownTitlesToCheck(CHECKED_AT)).resolves.toEqual([]);
  });

  it('checks trending titles first, then popular ones, and skips fresh ones', async () => {
    const rare = await addTitle({ popularity: 1 });
    const popular = await addTitle({ popularity: 90 });
    const trending = await addTitle({ trendingRank: 1, popularity: 5 });
    const old = await addTitle({ popularity: 50, checkedAt: new Date('2026-01-01T00:00:00Z') });
    await addTitle({ checkedAt: CHECKED_AT });

    await expect(ownTitlesToCheck(new Date('2026-07-01T00:00:00Z'))).resolves.toEqual(
      [trending, popular, old, rare].map(({ mediaItemId }) => mediaItemId),
    );
  });
});
