import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { DrizzleShowRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-show.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const KEPT_NUMBER = 1;

describeWithDatabase('episodes that TMDB drops from a show on a migrated database', () => {
  let client: postgres.Sql;
  let userId: string;
  let mediaItemId: string;
  let episodeIds: string[];

  async function syncOnlyFirstEpisode(): Promise<void> {
    const db = drizzle(client, { schema });
    const unused = {} as never;
    const repo = new DrizzleShowRepository(
      db,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
    );
    await db.transaction((tx) =>
      repo.upsertDetails(tx, mediaItemId, {
        totalSeasons: 1,
        seasons: [{ number: 1, episodes: [{ number: KEPT_NUMBER, title: 'Episode' }] }],
      }),
    );
  }

  async function storedNumbers(): Promise<number[]> {
    const rows = await client`select e.number from episodes e join shows s on s.id = e.show_id
      where s.media_item_id = ${mediaItemId} order by e.number`;
    return rows.map(({ number }) => number);
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 2 });
  });

  beforeEach(async () => {
    userId = randomUUID();
    mediaItemId = randomUUID();
    const showId = randomUUID();
    const seasonId = randomUUID();
    episodeIds = Array.from({ length: 4 }, () => randomUUID());
    await client`insert into users (id, email, username, password_hash)
      values (${userId}, ${`${userId}@example.com`}, ${userId.slice(0, 20)}, 'unused')`;
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'show', ${Math.floor(Math.random() * 1_000_000_000)},
        'Shrinking Show', ${`shrinking-${mediaItemId}`})`;
    await client`insert into shows (id, media_item_id) values (${showId}, ${mediaItemId})`;
    await client`insert into seasons (id, show_id, number) values (${seasonId}, ${showId}, 1)`;
    for (const [index, id] of episodeIds.entries()) {
      await client`insert into episodes (id, season_id, show_id, number, title)
        values (${id}, ${seasonId}, ${showId}, ${index + 1}, 'Episode')`;
    }
    await client`insert into user_media_state (user_id, media_item_id, state)
      values (${userId}, ${mediaItemId}, 'completed')`;
  });

  afterEach(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id = ${userId}`;
  });

  afterAll(async () => {
    await client.end({ timeout: 2 });
  });

  it('keeps the ones seen the first time or in a rewatch and removes the rest', async () => {
    const [, seenFirst, seenAgain, waiting] = episodeIds;
    const viewingId = randomUUID();
    await client`insert into user_episode_progress (user_id, episode_id)
      values (${userId}, ${seenFirst})`;
    await client`insert into user_viewings (id, user_id, media_item_id, is_rewatch, status)
      values (${viewingId}, ${userId}, ${mediaItemId}, true, 'active')`;
    await client`insert into user_viewing_episodes (viewing_id, episode_id, watched_at)
      values (${viewingId}, ${seenAgain}, now()), (${viewingId}, ${waiting}, null)`;

    await syncOnlyFirstEpisode();

    await expect(storedNumbers()).resolves.toEqual([KEPT_NUMBER, 2, 3]);
  });
});
