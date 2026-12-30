import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { addUtcDays, middayUtcOfCalendarDate } from '@/common/utils/date.util';
import * as schema from '@/database/schema';
import { DrizzleShowRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-show.repository';
import { type RenumberedEpisode } from '@/modules/shared/contracts';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const PREMIERE = middayUtcOfCalendarDate('2020-01-01');
const SEEN_FIRST = '2021-01-01T10:00:00.000Z';
const SEEN_LATER = '2022-01-01T10:00:00.000Z';

type Listing = Record<string, number>;

const airedInWeek = (week: number): Date => addUtcDays(PREMIERE, week * 7);

function placeOf(key: string): { seasonNumber: number; number: number } {
  const [seasonNumber, number] = key.split('x').map(Number);
  return { seasonNumber, number };
}

function move(from: string, to: string, week: number): RenumberedEpisode {
  return { from: placeOf(from), to: placeOf(to), airDate: airedInWeek(week) };
}

describeWithDatabase('episodes that get new numbers on a migrated database', () => {
  let client: postgres.Sql;
  let users: string[];
  let mediaItemId: string;
  let showId: string;
  let ids: Record<string, string>;

  async function store(listing: Listing): Promise<void> {
    ids = {};
    for (const [key, week] of Object.entries(listing)) {
      const { seasonNumber, number } = placeOf(key);
      ids[key] = randomUUID();
      await client`insert into seasons (id, show_id, number)
        values (${randomUUID()}, ${showId}, ${seasonNumber}) on conflict do nothing`;
      await client`insert into episodes (id, season_id, show_id, number, title, air_date)
        select ${ids[key]}, id, ${showId}, ${number}, ${`Серія тижня ${week}`},
          ${airedInWeek(week).toISOString()}::timestamptz at time zone 'UTC'
        from seasons where show_id = ${showId} and number = ${seasonNumber}`;
    }
  }

  async function sync(listing: Listing, renumberedEpisodes: RenumberedEpisode[]): Promise<void> {
    const db = drizzle(client, { schema });
    const unused = {} as never;
    const shows = new DrizzleShowRepository(
      db,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
    );
    const numbers = [...new Set(Object.keys(listing).map((key) => placeOf(key).seasonNumber))];
    await db.transaction((tx) =>
      shows.upsertDetails(tx, mediaItemId, {
        totalSeasons: numbers.length,
        renumberedEpisodes,
        seasons: numbers.map((season) => ({
          number: season,
          episodes: Object.entries(listing)
            .filter(([key]) => placeOf(key).seasonNumber === season)
            .map(([key, week]) => ({
              number: placeOf(key).number,
              title: `Week ${week}`,
              airDate: airedInWeek(week),
            })),
        })),
      }),
    );
  }

  async function watch(key: string, watchedAt = SEEN_FIRST, userId = users[0]): Promise<void> {
    await client`insert into user_episode_progress (user_id, episode_id, watched_at)
      values (${userId}, ${ids[key]}, ${watchedAt})`;
  }

  async function subscribe(told: { season: number; episode: string }): Promise<void> {
    await client`insert into user_subscriptions
      (user_id, media_item_id, trigger, last_notified_season_number)
      values (${users[0]}, ${mediaItemId}, 'new_season', ${told.season})`;
    await client`insert into user_subscriptions
      (user_id, media_item_id, trigger, last_notified_episode_key)
      values (${users[0]}, ${mediaItemId}, 'new_episode', ${told.episode})`;
  }

  async function toldAbout(): Promise<{ season: number; episode: string }> {
    const [told] = await client`select max(last_notified_season_number) as season,
      max(last_notified_episode_key) as episode
      from user_subscriptions where media_item_id = ${mediaItemId}`;
    return { season: told.season, episode: told.episode };
  }

  async function startRewatch(listed: Record<string, string | null>): Promise<void> {
    const viewingId = randomUUID();
    await client`insert into user_media_state (user_id, media_item_id, state)
      values (${users[0]}, ${mediaItemId}, 'completed')`;
    await client`insert into user_viewings (id, user_id, media_item_id, is_rewatch, status)
      values (${viewingId}, ${users[0]}, ${mediaItemId}, true, 'active')`;
    for (const [key, watchedAt] of Object.entries(listed)) {
      await client`insert into user_viewing_episodes (viewing_id, episode_id, watched_at)
        values (${viewingId}, ${ids[key]}, ${watchedAt})`;
    }
  }

  async function titles(): Promise<Record<string, string>> {
    const rows = await client`
      select se.number || 'x' || e.number as key, e.title from episodes e
      join seasons se on se.id = e.season_id where e.show_id = ${showId}
      order by se.number, e.number`;
    return Object.fromEntries(rows.map(({ key, title }) => [key, title]));
  }

  async function marks(userId = users[0]): Promise<Record<string, string>> {
    const rows = await client`
      select se.number || 'x' || e.number as key, p.watched_at from user_episode_progress p
      join episodes e on e.id = p.episode_id join seasons se on se.id = e.season_id
      where p.user_id = ${userId} and e.show_id = ${showId} order by se.number, e.number`;
    return Object.fromEntries(
      rows.map(({ key, watched_at }) => [key, new Date(watched_at).toISOString()]),
    );
  }

  async function rewatched(): Promise<Record<string, string | null>> {
    const rows = await client`
      select se.number || 'x' || e.number as key, v.watched_at from user_viewing_episodes v
      join episodes e on e.id = v.episode_id join seasons se on se.id = e.season_id
      where e.show_id = ${showId} order by se.number, e.number`;
    return Object.fromEntries(
      rows.map(({ key, watched_at }) => [key, watched_at && new Date(watched_at).toISOString()]),
    );
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 2 });
  });

  beforeEach(async () => {
    users = [randomUUID(), randomUUID()];
    mediaItemId = randomUUID();
    showId = randomUUID();
    for (const id of users) {
      await client`insert into users (id, email, username, password_hash)
        values (${id}, ${`${id}@example.com`}, ${id.slice(0, 20)}, 'unused')`;
    }
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'show', ${Math.floor(Math.random() * 1_000_000_000)},
        'Renumbered Show', ${`renumbered-${mediaItemId}`})`;
    await client`insert into shows (id, media_item_id) values (${showId}, ${mediaItemId})`;
  });

  afterEach(async () => {
    const [{ parked }] = await client`select count(*)::int as parked from episodes
      where show_id = ${showId} and number < 0`;
    expect(parked).toBe(0);
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id = any(${users})`;
  });

  afterAll(async () => {
    await client.end({ timeout: 2 });
  });

  it('carries marks and names along a chain of shifted seasons', async () => {
    await store({ '1x1': 1, '1x2': 2, '2x1': 11, '2x2': 12 });
    await watch('1x1');
    await watch('2x2', SEEN_LATER);

    await sync({ '1x1': 0, '2x1': 1, '2x2': 2, '3x1': 11, '3x2': 12 }, [
      move('1x1', '2x1', 1),
      move('1x2', '2x2', 2),
      move('2x1', '3x1', 11),
      move('2x2', '3x2', 12),
    ]);

    await expect(marks()).resolves.toEqual({ '2x1': SEEN_FIRST, '3x2': SEEN_LATER });
    await expect(titles()).resolves.toEqual({
      '1x1': 'Week 0',
      '2x1': 'Серія тижня 1',
      '2x2': 'Серія тижня 2',
      '3x1': 'Серія тижня 11',
      '3x2': 'Серія тижня 12',
    });
  });

  it('swaps two episodes', async () => {
    await store({ '1x1': 1, '1x2': 2 });
    await watch('1x1');

    await sync({ '1x1': 2, '1x2': 1 }, [move('1x1', '1x2', 1), move('1x2', '1x1', 2)]);

    await expect(marks()).resolves.toEqual({ '1x2': SEEN_FIRST });
    await expect(titles()).resolves.toEqual({ '1x1': 'Серія тижня 2', '1x2': 'Серія тижня 1' });
  });

  it('gives the marks to the same episode when it is already stored under the new number', async () => {
    await store({ '1x1': 1, '1x2': 2, '2x1': 1, '2x2': 2 });
    await watch('1x1', SEEN_LATER);
    await watch('1x2');
    await watch('2x1', SEEN_FIRST);
    await watch('1x1', SEEN_LATER, users[1]);
    await startRewatch({ '1x1': SEEN_LATER, '1x2': null, '2x1': null, '2x2': SEEN_FIRST });

    await sync({ '2x1': 1, '2x2': 2 }, [move('1x1', '2x1', 1), move('1x2', '2x2', 2)]);

    await expect(marks()).resolves.toEqual({ '2x1': SEEN_FIRST, '2x2': SEEN_FIRST });
    await expect(marks(users[1])).resolves.toEqual({ '2x1': SEEN_LATER });
    await expect(rewatched()).resolves.toEqual({ '2x1': SEEN_LATER, '2x2': SEEN_FIRST });
    await expect(titles()).resolves.toEqual({ '2x1': 'Серія тижня 1', '2x2': 'Серія тижня 2' });
  });

  it('joins two parts that the plan lists as one episode', async () => {
    await store({ '1x1': 1, '1x2': 1 });
    await watch('1x1', SEEN_LATER);
    await watch('1x2', SEEN_FIRST);

    await sync({ '2x1': 1 }, [move('1x1', '2x1', 1), move('1x2', '2x1', 1)]);

    await expect(marks()).resolves.toEqual({ '2x1': SEEN_FIRST });
    await expect(titles()).resolves.toEqual({ '2x1': 'Серія тижня 1' });
  });

  it('keeps the earlier date when both copies of an episode are watched', async () => {
    await store({ '1x1': 1, '1x2': 2, '2x1': 1, '2x2': 2 });
    await watch('1x1', SEEN_FIRST);
    await watch('2x1', SEEN_LATER);
    await watch('1x2', SEEN_LATER);
    await watch('2x2', SEEN_FIRST);

    await sync({ '2x1': 1, '2x2': 2 }, [move('1x1', '2x1', 1), move('1x2', '2x2', 2)]);

    await expect(marks()).resolves.toEqual({ '2x1': SEEN_FIRST, '2x2': SEEN_FIRST });
  });

  it('keeps the known date when the other copy has only a guessed one', async () => {
    await store({ '1x1': 1, '1x2': 2, '2x1': 1, '2x2': 2 });
    await watch('1x1', SEEN_LATER);
    await watch('2x1', SEEN_FIRST);
    await watch('1x2', SEEN_FIRST);
    await watch('2x2', SEEN_LATER);
    await client`update user_episode_progress set date_known = false
      where episode_id in (${ids['2x1']}, ${ids['1x2']})`;

    await sync({ '2x1': 1, '2x2': 2 }, [move('1x1', '2x1', 1), move('1x2', '2x2', 2)]);

    await expect(marks()).resolves.toEqual({ '2x1': SEEN_LATER, '2x2': SEEN_LATER });
    const [{ known }] = await client`select bool_and(date_known) as known
      from user_episode_progress where user_id = ${users[0]}`;
    expect(known).toBe(true);
  });

  it('does not move the new episode when a second sync still plans the old move', async () => {
    const moves = [move('1x1', '2x1', 1)];
    const listing = { '1x1': 0, '2x1': 1 };
    await store({ '1x1': 1 });
    await watch('1x1');
    await sync(listing, moves);
    const [{ id }] = await client`select e.id from episodes e join seasons s on s.id = e.season_id
      where e.show_id = ${showId} and s.number = 1 and e.number = 1`;
    ids['1x1'] = id;
    await watch('1x1', SEEN_LATER);

    await sync(listing, moves);

    await expect(marks()).resolves.toEqual({ '1x1': SEEN_LATER, '2x1': SEEN_FIRST });
  });

  it('adds the marks to a row whose own move no longer fits', async () => {
    await store({ '1x1': 1, '2x1': 11 });
    await watch('1x1');
    await watch('2x1', SEEN_LATER, users[1]);

    await sync({ '2x1': 1, '3x1': 11 }, [move('1x1', '2x1', 1), move('2x1', '3x1', 12)]);

    await expect(marks()).resolves.toEqual({ '2x1': SEEN_FIRST });
    await expect(marks(users[1])).resolves.toEqual({ '2x1': SEEN_LATER });
  });

  it('moves unwatched episodes too and drops the season they leave empty', async () => {
    await store({ '1x1': 1, '1x2': 2, '4x1': 11 });

    await sync({ '1x1': 1, '1x2': 2, '2x1': 11 }, [move('4x1', '2x1', 11)]);

    await expect(titles()).resolves.toEqual({
      '1x1': 'Серія тижня 1',
      '1x2': 'Серія тижня 2',
      '2x1': 'Серія тижня 11',
    });
    const seasons = await client`select number from seasons where show_id = ${showId}
      order by number`;
    expect(seasons.map(({ number }) => number)).toEqual([1, 2]);
  });

  it('leaves the episode when the sync does not list its new number', async () => {
    await store({ '1x1': 1 });
    await watch('1x1');

    await sync({ '1x1': 1, '2x1': 2 }, [move('1x1', '2x7', 1)]);

    await expect(marks()).resolves.toEqual({ '1x1': SEEN_FIRST });
  });

  describe('what subscribers were already told about', () => {
    const NOT_AIRED_YET = 5000;

    it('follows the last aired episode into a later season', async () => {
      await store({ '1x1': 1, '1x2': 2, '1x3': 3, '1x4': NOT_AIRED_YET });
      await subscribe({ season: 1, episode: 'S1E3' });

      await sync({ '1x1': 1, '2x1': 2, '3x1': 3, '4x1': NOT_AIRED_YET }, [
        move('1x2', '2x1', 2),
        move('1x3', '3x1', 3),
        move('1x4', '4x1', NOT_AIRED_YET),
      ]);

      await expect(toldAbout()).resolves.toEqual({ season: 3, episode: 'S3E1' });
    });

    it('follows it from a year season to the usual one where it is stored already', async () => {
      await store({ '1x1': 1, '1x2': 2, '2007x1': 1, '2007x2': 2 });
      await subscribe({ season: 2007, episode: 'S2007E2' });

      await sync({ '1x1': 1, '1x2': 2 }, [move('2007x1', '1x1', 1), move('2007x2', '1x2', 2)]);

      await expect(toldAbout()).resolves.toEqual({ season: 1, episode: 'S1E2' });
    });

    it('stays with a season whose last aired episode stays', async () => {
      await store({ '2x1': 1, '2x2': 2 });
      await subscribe({ season: 2, episode: 'S2E2' });

      await sync({ '1x1': 1, '2x2': 2 }, [move('2x1', '1x1', 1)]);

      await expect(toldAbout()).resolves.toEqual({ season: 2, episode: 'S2E2' });
    });

    it('follows it when a later episode of that season is in no source any more', async () => {
      await store({ '1x1': 1, '2007x1': 1, '2007x2': 2 });
      await watch('2007x1');
      await subscribe({ season: 2007, episode: 'S2007E1' });

      await sync({ '1x1': 1 }, [move('2007x1', '1x1', 1)]);

      expect(Object.keys(await titles())).toEqual(['1x1']);
      await expect(toldAbout()).resolves.toEqual({ season: 1, episode: 'S1E1' });
    });

    it.each([
      ['later', '2026x2', '2026x1', 1],
      ['earlier', '2026x1', '2026x2', 2],
    ])(
      'stays when an %s episode of that season is in no source but someone watched it',
      async (_order, leftover, moved, week) => {
        await store({ '2026x1': 1, '2026x2': 2 });
        await watch(leftover, SEEN_FIRST, users[1]);
        await subscribe({ season: 2026, episode: 'S2026E9' });

        await sync({ '1x1': week }, [move(moved, '1x1', week)]);

        expect(Object.keys(await titles())).toEqual(['1x1', leftover]);
        await expect(toldAbout()).resolves.toMatchObject({ season: 2026 });
      },
    );

    it('moves once along a chain of shifted seasons and not again with a second sync', async () => {
      const listing = { '1x1': 0, '2x1': 1, '3x1': 11 };
      const moves = [move('1x1', '2x1', 1), move('2x1', '3x1', 11)];
      await store({ '1x1': 1, '2x1': 11 });
      await subscribe({ season: 1, episode: 'S1E1' });

      await sync(listing, moves);
      await sync(listing, moves);

      await expect(toldAbout()).resolves.toEqual({ season: 2, episode: 'S2E1' });
    });

    it('leaves the subscribers of another show', async () => {
      const otherId = randomUUID();
      await client`insert into media_items (id, type, tmdb_id, title, slug)
        values (${otherId}, 'show', ${Math.floor(Math.random() * 1_000_000_000)},
          'Other Show', ${`other-${otherId}`})`;
      await client`insert into user_subscriptions
        (user_id, media_item_id, trigger, last_notified_season_number, last_notified_episode_key)
        values (${users[0]}, ${otherId}, 'new_season', 1, 'S1E1')`;
      await store({ '1x1': 1 });

      await sync({ '2x1': 1 }, [move('1x1', '2x1', 1)]);

      const [other] = await client`select last_notified_season_number as season,
        last_notified_episode_key as episode
        from user_subscriptions where media_item_id = ${otherId}`;
      await client`delete from media_items where id = ${otherId}`;
      expect({ ...other }).toEqual({ season: 1, episode: 'S1E1' });
    });
  });
});
