import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { addUtcDays, startOfUtcDay } from '@/common/utils/date.util';
import * as schema from '@/database/schema';
import {
  noSupplementalRatings,
  type SupplementalRatings,
} from '@/modules/ingestion/domain/ports/supplemental-ratings.port';
import { type SupplementalRatingsFetchWindow } from '@/modules/ingestion/domain/repositories/supplemental-ratings-backfill.repository.interface';
import { SupplementalRatingsBackfillRepository } from '@/modules/ingestion/infrastructure/repositories/supplemental-ratings-backfill.repository';
import {
  MDBLIST_RATINGS_REFRESH_DAYS,
  MDBLIST_RATINGS_SETTLE_DAYS,
  MDBLIST_RECENT_RELEASE_DAYS,
  MDBLIST_RECENT_RELEASE_REFRESH_DAYS,
} from '@/modules/ingestion/ingestion.constants';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const NOW = new Date('2027-01-01T12:00:00.000Z');
const REFETCH_MIGRATION = join(__dirname, '../../drizzle_v2/0081_refetch_missing_imdb_ratings.sql');

const daysAgo = (days: number): Date => addUtcDays(NOW, -days);

const WINDOW: SupplementalRatingsFetchWindow = {
  releasedBy: NOW,
  fetchedBefore: daysAgo(MDBLIST_RATINGS_REFRESH_DAYS),
  recentReleaseFrom: addUtcDays(startOfUtcDay(NOW), -MDBLIST_RECENT_RELEASE_DAYS),
  recentReleaseFetchedBefore: daysAgo(MDBLIST_RECENT_RELEASE_REFRESH_DAYS),
  settlingReleaseFrom: addUtcDays(startOfUtcDay(NOW), -MDBLIST_RATINGS_SETTLE_DAYS),
};

interface StoredTitle {
  type: 'movie' | 'show';
  imdbId: string | null;
  ratingImdb: number | null;
  critics: number | null;
  audience: number | null;
  releasedDaysAgo: number;
  fetchedDaysAgo: number | null;
  traktVotes: number | null;
}

const COMPLETE_OLD_MOVIE: StoredTitle = {
  type: 'movie',
  imdbId: 'tt38973703',
  ratingImdb: 7.5,
  critics: 80,
  audience: 85,
  releasedDaysAgo: 1000,
  fetchedDaysAgo: 100,
  traktVotes: 3499,
};

describeWithDatabase('ratings from MDBList on a migrated database', () => {
  let client: postgres.Sql;
  let repository: SupplementalRatingsBackfillRepository;
  let stored: string[] = [];

  const store = async (title: Partial<StoredTitle>): Promise<string> => {
    const row = { ...COMPLETE_OLD_MOVIE, ...title };
    const id = randomUUID();
    const releaseDate = daysAgo(row.releasedDaysAgo).toISOString();
    const fetchedAt = row.fetchedDaysAgo === null ? null : daysAgo(row.fetchedDaysAgo);
    await client`insert into media_items
      (id, type, tmdb_id, imdb_id, title, slug, rating_imdb, rating_rotten_tomatoes,
        rating_rotten_tomatoes_audience, release_date, rt_fetched_at, vote_count_trakt)
      values (${id}, ${row.type}, ${1_500_000_000 + Math.floor(Math.random() * 500_000_000)},
        ${row.imdbId}, 'Від чужого імені', ${id}, ${row.ratingImdb}, ${row.critics},
        ${row.audience}, ${releaseDate},
        ${fetchedAt?.toISOString() ?? null}, ${row.traktVotes})`;
    if (row.type === 'movie') {
      await client`insert into movies (media_item_id, theatrical_release_date)
        values (${id}, ${releaseDate})`;
    }
    stored.push(id);
    return id;
  };

  const isDue = async (title: Partial<StoredTitle>): Promise<boolean> =>
    repository.isFetchDue(await store(title), WINDOW);

  const save = (id: string, ratings: Partial<SupplementalRatings>): Promise<void> =>
    repository.saveFetchResult(id, {
      fetchedAt: NOW,
      ratings: { ...noSupplementalRatings(), ...ratings },
      ratingsChangedAt: NOW,
    });

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 1, onnotice: () => undefined });
    repository = new SupplementalRatingsBackfillRepository(drizzle(client, { schema }));
  });

  afterEach(async () => {
    await client`delete from media_items where id = any(${stored}::uuid[])`;
    stored = [];
  });

  afterAll(async () => {
    await client.end();
  });

  it.each<[string, Partial<StoredTitle>, boolean]>([
    ['only the IMDb rating is missing', { ratingImdb: null }, true],
    ['only the critics score is missing', { critics: null }, true],
    ['only the audience score is missing', { audience: null }, true],
    ['a show misses the IMDb rating', { type: 'show', ratingImdb: null }, true],
    ['an old title has every rating', {}, false],
    ['a title of the last year has every rating', { releasedDaysAgo: 200 }, true],
    ['it was asked within 90 days', { ratingImdb: null, fetchedDaysAgo: 60 }, false],
    ['it was never asked', { ratingImdb: null, fetchedDaysAgo: null }, true],
    ['a new title was asked 4 days ago', { releasedDaysAgo: 10, fetchedDaysAgo: 4 }, true],
    ['a new title was asked 2 days ago', { releasedDaysAgo: 10, fetchedDaysAgo: 2 }, false],
    ['a movie is not out yet', { ratingImdb: null, releasedDaysAgo: -10 }, false],
    ['a show is not out yet', { type: 'show', ratingImdb: null, releasedDaysAgo: -10 }, false],
  ])('when %s', async (_case, title, due) => {
    await expect(isDue(title)).resolves.toBe(due);
  });

  it('stores the IMDb rating with its votes and then waits for the next window', async () => {
    const id = await store({ ratingImdb: null, releasedDaysAgo: 21 });

    await save(id, { imdbRating: 7.5, imdbVotes: 32791 });

    const [row] = await client`select rating_imdb, vote_count_imdb, rating_rotten_tomatoes,
      rating_rotten_tomatoes_audience from media_items where id = ${id}`;
    expect(row).toEqual({
      rating_imdb: 7.5,
      vote_count_imdb: 32791,
      rating_rotten_tomatoes: 80,
      rating_rotten_tomatoes_audience: 85,
    });
    await expect(repository.isFetchDue(id, WINDOW)).resolves.toBe(false);
  });

  it('keeps the stored IMDb rating when MDBList has none', async () => {
    const id = await store({});

    await save(id, { rottenTomatoesCritics: 81 });

    const [row] = await client`select rating_imdb, rating_rotten_tomatoes
      from media_items where id = ${id}`;
    expect(row).toEqual({ rating_imdb: 7.5, rating_rotten_tomatoes: 81 });
  });

  it('asks again at once only for voted titles that were answered before IMDb was read', async () => {
    const asked = { ratingImdb: null, releasedDaysAgo: 107, fetchedDaysAgo: 56 };
    const voted = await store(asked);
    const hardlyVoted = await store({ ...asked, traktVotes: 19 });
    const withoutImdbId = await store({ ...asked, imdbId: null });
    const rated = await store({ ...asked, ratingImdb: 7.4 });

    await client.unsafe(readFileSync(REFETCH_MIGRATION, 'utf8'));

    const due = await Promise.all(
      [voted, hardlyVoted, withoutImdbId, rated].map((id) => repository.isFetchDue(id, WINDOW)),
    );
    expect(due).toEqual([true, false, false, false]);
  });
});
