import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { DrizzleCommunityRatingRepository } from '@/modules/stats/infrastructure/repositories/drizzle-community-rating.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const OLD_SYNC = '2020-01-01 00:00:00';

describeWithDatabase('community ratings on a migrated database', () => {
  const tag = randomUUID().slice(0, 8);
  const viewers = [randomUUID(), randomUUID(), randomUUID()];
  let client: postgres.Sql;
  let ratings: DrizzleCommunityRatingRepository;
  let titles: string[];

  async function addTitle(average: number | null, count: number): Promise<string> {
    const id = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${id}, 'movie', ${Math.floor(Math.random() * 1_000_000_000)}, 'Dune', ${`dune-${id}`})`;
    await client`insert into media_stats
      (media_item_id, community_average_rating, community_rating_count, updated_at)
      values (${id}, ${average}, ${count}, ${OLD_SYNC}::text::timestamp)`;
    titles.push(id);
    return id;
  }

  async function rate(mediaItemId: string, ...scores: Array<number | null>): Promise<void> {
    for (const [index, rating] of scores.entries()) {
      await client`insert into user_media_state (user_id, media_item_id, state, rating)
        values (${viewers[index]}, ${mediaItemId}, 'completed', ${rating})`;
    }
  }

  async function statsOf(mediaItemId: string) {
    const [row] = await client`select community_average_rating as average,
        community_rating_count as count, updated_at::text as "syncedAt"
      from media_stats where media_item_id = ${mediaItemId}`;
    return row;
  }

  beforeAll(async () => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    ratings = new DrizzleCommunityRatingRepository(drizzle(client, { schema }));
    for (const [index, id] of viewers.entries()) {
      await client`insert into users (id, email, username, password_hash)
        values (${id}, ${`${tag}-${index}@example.com`}, ${`viewer${index}-${tag}`}, 'x')`;
    }
  });

  beforeEach(() => {
    titles = [];
  });

  afterEach(async () => {
    await client`delete from media_items where id in ${client(titles)}`;
  });

  afterAll(async () => {
    await client`delete from users where id in ${client(viewers)}`;
    await client.end({ timeout: 2 });
  });

  it('counts imported ratings without marking the title stats as fresh', async () => {
    const imported = await addTitle(null, 0);
    await rate(imported, 75, 80, 90);

    await expect(ratings.syncWithUserRatings([imported])).resolves.toEqual({
      updated: 1,
      reset: 0,
    });
    expect(await statsOf(imported)).toEqual({ average: 81.67, count: 3, syncedAt: OLD_SYNC });
  });

  it('writes nothing when the stored average is already right', async () => {
    const correct = await addTitle(81.67, 3);
    await rate(correct, 75, 80, 90);

    await expect(ratings.syncWithUserRatings([correct])).resolves.toEqual({ updated: 0, reset: 0 });
  });

  it('resets a title whose ratings are gone', async () => {
    const abandoned = await addTitle(90, 2);
    await rate(abandoned, null);

    await expect(ratings.syncWithUserRatings([abandoned])).resolves.toEqual({
      updated: 0,
      reset: 1,
    });
    expect(await statsOf(abandoned)).toEqual({ average: 0, count: 0, syncedAt: OLD_SYNC });
  });

  it('creates stats for a rated title that has none', async () => {
    const fresh = await addTitle(null, 0);
    await client`delete from media_stats where media_item_id = ${fresh}`;
    await rate(fresh, 70);

    await ratings.syncWithUserRatings([fresh]);
    expect(await statsOf(fresh)).toMatchObject({ average: 70, count: 1 });
  });

  it('touches only the requested titles, while a full sync fixes the rest', async () => {
    const requested = await addTitle(null, 0);
    const other = await addTitle(null, 0);
    const abandoned = await addTitle(90, 2);
    await rate(requested, 60);
    await rate(other, 80);

    await ratings.syncWithUserRatings([requested]);
    expect(await statsOf(other)).toMatchObject({ count: 0 });
    expect(await statsOf(abandoned)).toMatchObject({ count: 2 });

    await ratings.syncAllWithUserRatings();
    expect(await statsOf(other)).toMatchObject({ average: 80, count: 1 });
    expect(await statsOf(abandoned)).toMatchObject({ average: 0, count: 0 });
    await expect(ratings.syncAllWithUserRatings()).resolves.toEqual({ updated: 0, reset: 0 });
  });
});
