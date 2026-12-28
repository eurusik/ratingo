import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import {
  FINISHED_SHOW_STATES,
  type UserMediaState,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import type { FavoriteUpdatesQuery } from '@/modules/user-media/infrastructure/queries/favorite-updates.query';
import { DrizzleUserMediaStateRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-user-media-state.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const NOW = new Date('2026-12-26T15:00:00.000Z');
const AIRED = '2026-12-20T00:00:00.000Z';
const NOT_AIRED = '2027-01-10T00:00:00.000Z';

describeWithDatabase('a new episode of a finished show on a migrated database', () => {
  let client: postgres.Sql;
  let repo: DrizzleUserMediaStateRepository;
  let mediaItemId: string;
  let userId: string;
  let seenEpisodeId: string;
  let specialEpisodeId: string;
  let regularSeasonId: string;

  async function addSeason(showId: string, number: number): Promise<string> {
    const id = randomUUID();
    await client`insert into seasons (id, show_id, number) values (${id}, ${showId}, ${number})`;
    return id;
  }

  async function addEpisode(seasonId: string, number: number, airDate: string): Promise<string> {
    const id = randomUUID();
    const [{ show_id: showId }] = await client`select show_id from seasons where id = ${seasonId}`;
    await client`insert into episodes (id, season_id, show_id, number, title, air_date)
      values (${id}, ${seasonId}, ${showId}, ${number}, ${`Episode ${number}`},
        ${airDate}::text::timestamp)`;
    return id;
  }

  async function watch(episodeId: string): Promise<void> {
    await client`insert into user_episode_progress (user_id, episode_id)
      values (${userId}, ${episodeId})`;
  }

  async function finishAs(state: UserMediaState['state']): Promise<void> {
    await client`insert into user_media_state (user_id, media_item_id, state)
      values (${userId}, ${mediaItemId}, ${state})`;
  }

  async function stateAfterNewEpisode(): Promise<string> {
    for (const finishedState of FINISHED_SHOW_STATES) {
      await repo.bulkReturnToWatchingOnNewEpisode(mediaItemId, finishedState, NOW);
    }
    const [row] = await client`select state from user_media_state
      where user_id = ${userId} and media_item_id = ${mediaItemId}`;
    return row.state;
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    repo = new DrizzleUserMediaStateRepository(
      drizzle(client, { schema }),
      {} as FavoriteUpdatesQuery,
    );
  });

  beforeEach(async () => {
    mediaItemId = randomUUID();
    userId = randomUUID();
    const showId = randomUUID();
    await client`insert into users (id, email, username, password_hash)
      values (${userId}, ${`${userId}@example.com`}, ${userId.slice(0, 20)}, 'unused')`;
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'show', ${Math.floor(Math.random() * 1_000_000_000)},
        'Returning Show', ${`returning-${mediaItemId}`})`;
    await client`insert into shows (id, media_item_id) values (${showId}, ${mediaItemId})`;
    regularSeasonId = await addSeason(showId, 1);
    seenEpisodeId = await addEpisode(regularSeasonId, 1, AIRED);
    specialEpisodeId = await addEpisode(await addSeason(showId, 0), 1, AIRED);
  });

  afterEach(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id = ${userId}`;
  });

  afterAll(async () => {
    await client.end({ timeout: 2 });
  });

  it.each(FINISHED_SHOW_STATES)('returns a %s show to watching', async (state) => {
    await watch(seenEpisodeId);
    await finishAs(state);
    await addEpisode(regularSeasonId, 2, AIRED);

    await expect(stateAfterNewEpisode()).resolves.toBe('watching');
  });

  it('keeps an imported show without any marked episode completed', async () => {
    await finishAs('completed');
    await addEpisode(regularSeasonId, 2, AIRED);

    await expect(stateAfterNewEpisode()).resolves.toBe('completed');
  });

  it('does not count a watched special as progress of a completed show', async () => {
    await watch(specialEpisodeId);
    await finishAs('completed');

    await expect(stateAfterNewEpisode()).resolves.toBe('completed');
  });

  it('waits until the new episode has aired', async () => {
    await watch(seenEpisodeId);
    await finishAs('completed');
    await addEpisode(regularSeasonId, 2, NOT_AIRED);

    await expect(stateAfterNewEpisode()).resolves.toBe('completed');
  });

  it.each(['paused', 'dropped', 'planned'] as const)('leaves a %s show alone', async (state) => {
    await watch(seenEpisodeId);
    await finishAs(state);
    await addEpisode(regularSeasonId, 2, AIRED);

    await expect(stateAfterNewEpisode()).resolves.toBe(state);
  });
});
