import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import {
  USER_MEDIA_STATE_VALUES,
  type UserMediaState,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import type { FavoriteUpdatesQuery } from '@/modules/user-media/infrastructure/queries/favorite-updates.query';
import { DrizzleEpisodeProgressRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-episode-progress.repository';
import { DrizzleUserMediaStateRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-user-media-state.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const MIGRATIONS = ['0073_user_viewings', '0074_repeat_first_viewings'].map((name) => ({
  name,
  statements: readFileSync(join(__dirname, `../../drizzle_v2/${name}.sql`), 'utf8').split(
    '--> statement-breakpoint',
  ),
}));
const LONG_AGO = new Date('2020-05-01T20:00:00.000Z');
const LATER = new Date('2021-06-02T20:00:00.000Z');
const RECENTLY_MS = 60_000;

type Kind = 'movie' | 'show';

interface Viewing {
  watched_at: Date;
  date_known: boolean;
  is_rewatch: boolean;
  status: string;
}

describeWithDatabase('the first viewing of a title on a migrated database', () => {
  let client: postgres.Sql;
  let states: DrizzleUserMediaStateRepository;
  let progress: DrizzleEpisodeProgressRepository;
  let userId: string;
  let movieId: string;
  let showId: string;
  let episodes: string[];
  let specialId: string;

  async function addTitle(type: Kind): Promise<string> {
    const id = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${id}, ${type}, ${Math.floor(Math.random() * 1_000_000_000)}, 'Viewed', ${`viewed-${id}`})`;
    return id;
  }

  async function addSeason(showRowId: string, number: number, count: number): Promise<string[]> {
    const seasonId = randomUUID();
    await client`insert into seasons (id, show_id, number) values (${seasonId}, ${showRowId}, ${number})`;
    const ids = Array.from({ length: count }, () => randomUUID());
    for (const [index, id] of ids.entries()) {
      await client`insert into episodes (id, season_id, show_id, number, title)
        values (${id}, ${seasonId}, ${showRowId}, ${index + 1}, 'Episode')`;
    }
    return ids;
  }

  async function viewingsOf(mediaItemId: string): Promise<Viewing[]> {
    const rows = await client`select watched_at, date_known, is_rewatch, status
      from user_viewings where user_id = ${userId} and media_item_id = ${mediaItemId}`;
    return rows.map((row) => ({ ...row, watched_at: new Date(row.watched_at) }) as Viewing);
  }

  const setState = (
    mediaItemId: string,
    state: UserMediaState['state'],
    rating?: number | null,
  ): Promise<UserMediaState> =>
    states.upsertWithGuard({ userId, mediaItemId, state, rating }, () => undefined);

  const watchAt = (watched: ReadonlyArray<readonly [string, Date]>): Promise<void> =>
    progress.markManyWatched(
      userId,
      watched.map(([id]) => id),
      new Map(watched),
    );

  const importTitle = (
    mediaItemId: string,
    watchedAt: Date | null,
    { state = 'completed', overwrite = false } = {},
  ) => states.bulkImport(userId, [{ mediaItemId, state, rating: null, watchedAt }], overwrite);

  const isRecent = ({ watched_at: at }: Viewing): boolean =>
    Math.abs(Date.now() - at.getTime()) < RECENTLY_MS;

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 4, onnotice: () => undefined });
    const db = drizzle(client, { schema });
    states = new DrizzleUserMediaStateRepository(db, {} as FavoriteUpdatesQuery);
    progress = new DrizzleEpisodeProgressRepository(db);
  });

  beforeEach(async () => {
    userId = randomUUID();
    await client`insert into users (id, email, username, password_hash)
      values (${userId}, ${`${userId}@example.com`}, ${userId.slice(0, 20)}, 'unused')`;
    movieId = await addTitle('movie');
    showId = await addTitle('show');
    const showRowId = randomUUID();
    await client`insert into shows (id, media_item_id) values (${showRowId}, ${showId})`;
    episodes = await addSeason(showRowId, 1, 3);
    [specialId] = await addSeason(showRowId, 0, 1);
  });

  afterEach(async () => {
    await client`delete from media_items where id in ${client([movieId, showId])}`;
    await client`delete from users where id = ${userId}`;
  });

  afterAll(async () => {
    await client.end({ timeout: 2 });
  });

  describe('which titles count as watched', () => {
    const watchedStates: Record<Kind, Record<'unrated' | 'rated', readonly string[]>> = {
      movie: { unrated: ['completed'], rated: USER_MEDIA_STATE_VALUES },
      show: { unrated: ['completed', 'caught_up'], rated: ['completed', 'caught_up'] },
    };
    const cases = (['movie', 'show'] as const).flatMap((type) =>
      (['unrated', 'rated'] as const).flatMap((mark) =>
        USER_MEDIA_STATE_VALUES.map((state) => ({
          type,
          mark,
          state,
          count: watchedStates[type][mark].includes(state) ? 1 : 0,
        })),
      ),
    );

    it.each(cases)('$mark $state $type has $count viewing(s)', async (example) => {
      const mediaItemId = example.type === 'movie' ? movieId : showId;

      await setState(mediaItemId, example.state, example.mark === 'rated' ? 80 : null);

      await expect(viewingsOf(mediaItemId)).resolves.toHaveLength(example.count);
    });
  });

  describe('a movie', () => {
    it('gets one finished viewing dated now', async () => {
      await setState(movieId, 'completed');

      const [viewing] = await viewingsOf(movieId);
      expect(viewing).toMatchObject({ date_known: true, is_rewatch: false, status: 'finished' });
      expect(isRecent(viewing)).toBe(true);
    });

    it('keeps its date when the rating changes later', async () => {
      await importTitle(movieId, LONG_AGO);

      await setState(movieId, 'completed', 90);
      await states.upsert({ userId, mediaItemId: movieId, state: 'completed', rating: 70 });

      await expect(viewingsOf(movieId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LONG_AGO, date_known: true }),
      ]);
    });

    it('gets one viewing from parallel taps', async () => {
      await Promise.all(Array.from({ length: 8 }, () => setState(movieId, 'completed')));

      await expect(viewingsOf(movieId)).resolves.toHaveLength(1);
    });

    it('loses the viewing when the mark is undone', async () => {
      await setState(movieId, 'planned');
      await setState(movieId, 'completed');
      await setState(movieId, 'planned');

      await expect(viewingsOf(movieId)).resolves.toEqual([]);
    });

    it('stays watched by its rating when the state goes back to planned', async () => {
      await setState(movieId, 'completed', 80);
      await setState(movieId, 'planned');

      await expect(viewingsOf(movieId)).resolves.toHaveLength(1);
    });

    it('loses every viewing together with the library entry', async () => {
      await setState(movieId, 'completed');
      await client`insert into user_viewings (user_id, media_item_id, is_rewatch, watched_at)
        values (${userId}, ${movieId}, true, now())`;

      await states.delete(userId, movieId);

      await expect(viewingsOf(movieId)).resolves.toEqual([]);
    });
  });

  describe('a show', () => {
    it('is dated by its last watched episode', async () => {
      await watchAt([
        [episodes[1], LATER],
        [episodes[0], LONG_AGO],
      ]);
      await setState(showId, 'caught_up');

      await expect(viewingsOf(showId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LATER, date_known: true }),
      ]);
    });

    it('is not dated by a special', async () => {
      await watchAt([
        [episodes[0], LONG_AGO],
        [specialId, LATER],
      ]);
      await setState(showId, 'completed');

      await expect(viewingsOf(showId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LONG_AGO }),
      ]);
    });

    it('keeps the first date through a new season, a pause and a drop', async () => {
      await watchAt([[episodes[0], LONG_AGO]]);
      await setState(showId, 'caught_up');
      await setState(showId, 'watching');
      await watchAt([[episodes[1], LATER]]);
      await setState(showId, 'completed');
      await states.updateStateIfIn(userId, showId, ['completed'], 'paused');
      await setState(showId, 'dropped');

      await expect(viewingsOf(showId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LONG_AGO }),
      ]);
    });

    it('loses the viewing when one of its episodes is unmarked', async () => {
      await progress.markManyWatched(userId, episodes);
      await setState(showId, 'completed');

      await progress.markUnwatched(userId, episodes[2]);

      await expect(viewingsOf(showId)).resolves.toEqual([]);
      await expect(progress.countWatchedForMedia(userId, showId)).resolves.toBe(2);
    });

    it('keeps the viewing when an episode of a later season is unmarked', async () => {
      await watchAt([[episodes[0], LONG_AGO]]);
      await setState(showId, 'caught_up');
      await watchAt([[episodes[1], LATER]]);

      await progress.markManyUnwatched(userId, [episodes[1]]);

      await expect(viewingsOf(showId)).resolves.toHaveLength(1);
    });

    it('keeps the viewing when a special is unmarked', async () => {
      await watchAt([
        [specialId, LONG_AGO],
        [episodes[0], LATER],
      ]);
      await setState(showId, 'completed');

      await progress.markUnwatched(userId, specialId);

      await expect(viewingsOf(showId)).resolves.toHaveLength(1);
    });

    it('leaves the viewing of another person alone', async () => {
      const strangerId = randomUUID();
      await client`insert into users (id, email, username, password_hash)
        values (${strangerId}, ${`${strangerId}@example.com`}, ${strangerId.slice(0, 20)}, 'unused')`;
      await progress.markManyWatched(userId, episodes);
      await setState(showId, 'completed');

      await progress.markManyUnwatched(strangerId, episodes);

      await expect(viewingsOf(showId)).resolves.toHaveLength(1);
      await expect(progress.countWatchedForMedia(userId, showId)).resolves.toBe(3);
      await client`delete from users where id = ${strangerId}`;
    });
  });

  describe('an import', () => {
    it('without a date records a viewing whose date is not known', async () => {
      await importTitle(movieId, null);

      const [viewing] = await viewingsOf(movieId);
      expect(viewing.date_known).toBe(false);
      expect(isRecent(viewing)).toBe(true);
    });

    it('uses the date from the source', async () => {
      await importTitle(showId, LONG_AGO);

      await expect(viewingsOf(showId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LONG_AGO, date_known: true }),
      ]);
    });

    it('records nothing for titles that are only planned', async () => {
      await importTitle(movieId, null, { state: 'planned' });

      await expect(viewingsOf(movieId)).resolves.toEqual([]);
    });

    it.each([true, false])('keeps the existing viewing, overwrite %p', async (overwrite) => {
      await importTitle(movieId, LONG_AGO);
      await importTitle(movieId, LATER, { overwrite });

      await expect(viewingsOf(movieId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LONG_AGO }),
      ]);
    });

    it('drops the viewing when its last episode, moved to the air time, is unmarked', async () => {
      const watchDay = new Date('2020-05-01T00:00:00.000Z');
      const airedThatEvening = new Date('2020-05-01T20:00:00.000Z');
      await importTitle(showId, watchDay);
      await watchAt([
        [episodes[0], new Date('2020-04-24T20:00:00.000Z')],
        [episodes[1], airedThatEvening],
      ]);

      await progress.markUnwatched(userId, episodes[1]);

      await expect(viewingsOf(showId)).resolves.toEqual([]);
    });

    it('drops a dated viewing when an episode without a date is unmarked', async () => {
      await importTitle(showId, LONG_AGO);
      await progress.markManyWatched(userId, episodes, new Map([[episodes[0], LONG_AGO]]));

      await progress.markManyUnwatched(userId, [episodes[2]]);

      await expect(viewingsOf(showId)).resolves.toEqual([]);
    });

    it('drops an undated viewing when an episode is unmarked', async () => {
      await importTitle(showId, null);
      await progress.markManyWatched(userId, episodes, new Map());

      await progress.markUnwatched(userId, episodes[0]);

      await expect(viewingsOf(showId)).resolves.toEqual([]);
    });
  });

  describe.each(MIGRATIONS)('the migration $name', ({ statements }) => {
    const migrate = async (): Promise<void> => {
      await client.begin(async (tx) => {
        for (const statement of statements) await tx.unsafe(statement);
      });
    };

    const existingEntry = (
      mediaItemId: string,
      state: string,
      rating: number | null = null,
    ): Promise<unknown> =>
      client`insert into user_media_state (user_id, media_item_id, state, rating, created_at)
        values (${userId}, ${mediaItemId}, ${state}, ${rating}, '2020-05-01 20:00:00')`;

    it('gives an old movie an undated viewing at the time of its entry, once', async () => {
      await existingEntry(movieId, 'completed');

      await migrate();
      await migrate();

      await expect(viewingsOf(movieId)).resolves.toEqual([
        { watched_at: LONG_AGO, date_known: false, is_rewatch: false, status: 'finished' },
      ]);
    });

    it('dates an old show by its last watched episode', async () => {
      await existingEntry(showId, 'caught_up');
      await watchAt([
        [episodes[0], LONG_AGO],
        [episodes[1], LATER],
      ]);

      await migrate();

      await expect(viewingsOf(showId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LATER, date_known: true }),
      ]);
    });

    it('gives an old show without episodes an undated viewing', async () => {
      await existingEntry(showId, 'completed');

      await migrate();

      await expect(viewingsOf(showId)).resolves.toEqual([
        expect.objectContaining({ watched_at: LONG_AGO, date_known: false }),
      ]);
    });

    it('skips titles that were not watched', async () => {
      await existingEntry(movieId, 'planned');
      await existingEntry(showId, 'watching', 80);

      await migrate();

      await expect(viewingsOf(movieId)).resolves.toEqual([]);
      await expect(viewingsOf(showId)).resolves.toEqual([]);
    });
  });

  it('allows one active rewatch at a time', async () => {
    await setState(showId, 'completed');
    const start = () =>
      client`insert into user_viewings (user_id, media_item_id, is_rewatch, status)
        values (${userId}, ${showId}, true, 'active')`;

    await start();

    await expect(start()).rejects.toMatchObject({
      constraint_name: 'user_viewings_one_active_uniq',
    });
  });
});
