import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { MS_PER_DAY } from '@/common/constants';
import * as schema from '@/database/schema';
import { type UserMediaState } from '@/modules/user-media/domain/entities/user-media-state.entity';
import { REWATCH_CHANGE } from '@/modules/user-media/domain/repositories/rewatch.repository.interface';
import { VIEWING_CHANGE } from '@/modules/user-media/domain/repositories/viewing.repository.interface';
import { DrizzleMediaProgressReaderAdapter } from '@/modules/user-media/infrastructure/adapters/drizzle-media-progress-reader.adapter';
import type { FavoriteUpdatesQuery } from '@/modules/user-media/infrastructure/queries/favorite-updates.query';
import { UpNextQuery } from '@/modules/user-media/infrastructure/queries/up-next.query';
import { DrizzleEpisodeProgressRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-episode-progress.repository';
import { DrizzleRewatchRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-rewatch.repository';
import { DrizzleUserMediaStateRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-user-media-state.repository';
import { DrizzleViewingRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-viewing.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const NOW = new Date('2026-12-20T18:00:00.000Z');
const AIRED = new Date('2020-01-01T00:00:00.000Z');
const FIRST_TIME = new Date('2021-05-01T20:00:00.000Z');
const AIRED_AFTER_FIRST_TIME = new Date('2024-05-01T20:00:00.000Z');
const LATER = new Date(NOW.getTime() + MS_PER_DAY);
const NEXT_WEEK = new Date(NOW.getTime() + 7 * MS_PER_DAY);

describeWithDatabase('watching a show again on a migrated database', () => {
  let client: postgres.Sql;
  let states: DrizzleUserMediaStateRepository;
  let viewings: DrizzleViewingRepository;
  let rewatches: DrizzleRewatchRepository;
  let progress: DrizzleEpisodeProgressRepository;
  let upNext: UpNextQuery;
  let progressReader: DrizzleMediaProgressReaderAdapter;
  let userId: string;
  let mediaItemId: string;
  let showId: string;
  let seasonIds: Map<number, string>;
  let episodes: string[];
  const addedUsers: string[] = [];
  const addedTitles: string[] = [];

  async function addUser(): Promise<string> {
    const id = randomUUID();
    await client`insert into users (id, email, username, password_hash)
      values (${id}, ${`${id}@example.com`}, ${id.slice(0, 20)}, 'unused')`;
    addedUsers.push(id);
    return id;
  }

  async function addTitle(type: 'movie' | 'show'): Promise<string> {
    const id = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${id}, ${type}, ${Math.floor(Math.random() * 1_000_000_000)}, 'Again', ${`again-${id}`})`;
    addedTitles.push(id);
    return id;
  }

  async function addEpisode(season: number, number: number, airDate: Date | null): Promise<string> {
    if (!seasonIds.has(season)) {
      const seasonId = randomUUID();
      await client`insert into seasons (id, show_id, number) values (${seasonId}, ${showId}, ${season})`;
      seasonIds.set(season, seasonId);
    }
    const id = randomUUID();
    await client`insert into episodes (id, season_id, show_id, number, title, air_date)
      values (${id}, ${seasonIds.get(season)!}, ${showId}, ${number}, 'Episode', ${airDate?.toISOString() ?? null})`;
    return id;
  }

  const setStatus = (status: string) =>
    client`update shows set status = ${status} where id = ${showId}`;

  const stateOf = async () => (await states.findOne(userId, mediaItemId))?.state;

  const ref = (viewingId: string) => ({ userId, mediaItemId, viewingId });

  const watchFirstTime = async (
    watched = episodes,
    state: UserMediaState['state'] = 'completed',
  ) => {
    await progress.markManyWatched(userId, watched, new Map(watched.map((id) => [id, FIRST_TIME])));
    await states.upsert({ userId, mediaItemId, state });
  };

  const start = async (viewingId: string = randomUUID(), at = NOW): Promise<string> => {
    const { change } = await rewatches.start(ref(viewingId), at);
    expect(change).toBe(REWATCH_CHANGE.DONE);
    return viewingId;
  };

  const watchAgain = (episodeIds: string[], at = LATER) =>
    rewatches.markWatched({ userId, mediaItemId, episodeIds }, at);

  const unwatch = (episodeIds: string[]) =>
    rewatches.markUnwatched({ userId, mediaItemId, episodeIds });

  const statusOf = async (viewingId: string): Promise<string | undefined> => {
    const [row] = await client`select status from user_viewings where id = ${viewingId}`;
    return row?.status as string | undefined;
  };

  const firstWatches = async () => {
    const rows = await client`select episode_id, watched_at, date_known from user_episode_progress
      where user_id = ${userId}`;
    return new Map(
      rows.map((row) => [
        row.episode_id as string,
        { at: new Date(row.watched_at), known: row.date_known },
      ]),
    );
  };

  const listed = async () =>
    (await viewings.listForTitle(userId, mediaItemId)).map(({ number, watchedAt }) => [
      number,
      watchedAt,
    ]);

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 6, onnotice: () => undefined });
    const db = drizzle(client, { schema });
    states = new DrizzleUserMediaStateRepository(db, {} as FavoriteUpdatesQuery);
    viewings = new DrizzleViewingRepository(db);
    rewatches = new DrizzleRewatchRepository(db);
    progress = new DrizzleEpisodeProgressRepository(db);
    upNext = new UpNextQuery(db);
    progressReader = new DrizzleMediaProgressReaderAdapter(db);
  });

  beforeEach(async () => {
    userId = await addUser();
    mediaItemId = await addTitle('show');
    showId = randomUUID();
    seasonIds = new Map();
    await client`insert into shows (id, media_item_id, status) values (${showId}, ${mediaItemId}, 'Ended')`;
    episodes = [
      await addEpisode(1, 1, AIRED),
      await addEpisode(1, 2, AIRED),
      await addEpisode(2, 1, AIRED),
    ];
  });

  afterAll(async () => {
    await client`delete from media_items where id in ${client(addedTitles)}`;
    await client`delete from users where id in ${client(addedUsers)}`;
    await client.end();
  });

  describe('starting', () => {
    it.each(['completed', 'caught_up'] as const)(
      'moves a %s show to watching and lists its aired regular episodes',
      async (state) => {
        await addEpisode(0, 1, AIRED);
        await addEpisode(2, 2, NEXT_WEEK);
        await addEpisode(2, 3, null);
        await watchFirstTime(episodes, state);

        const outcome = await rewatches.start(ref(randomUUID()), NOW);

        expect(outcome).toEqual({
          change: REWATCH_CHANGE.DONE,
          transition: { previous: state, current: 'watching' },
        });
        expect(await stateOf()).toBe('watching');
        const rewatch = await rewatches.findProgress(userId, showId, NOW);
        expect(rewatch).toMatchObject({ number: 2, newEpisodeIds: [] });
        expect(rewatch?.episodes).toEqual([
          { episodeId: episodes[0], seasonNumber: 1, isWatched: false },
          { episodeId: episodes[1], seasonNumber: 1, isWatched: false },
          { episodeId: episodes[2], seasonNumber: 2, isWatched: false },
        ]);
      },
    );

    it('keeps the first viewing, its episodes and their dates', async () => {
      await watchFirstTime();
      const before = await firstWatches();

      await start();

      expect(await firstWatches()).toEqual(before);
      expect(await listed()).toEqual([[1, FIRST_TIME]]);
    });

    it('starts one rewatch when the same request comes twice at once', async () => {
      await watchFirstTime();
      const viewingId = randomUUID();

      const outcomes = await Promise.all([
        rewatches.start(ref(viewingId), NOW),
        rewatches.start(ref(viewingId), NOW),
      ]);

      expect(outcomes.map(({ change }) => change)).toEqual([
        REWATCH_CHANGE.DONE,
        REWATCH_CHANGE.DONE,
      ]);
      const rows =
        await client`select id from user_viewings where user_id = ${userId} and is_rewatch`;
      expect(rows).toHaveLength(1);
    });

    it('refuses a second rewatch from another device', async () => {
      await watchFirstTime();

      const outcomes = await Promise.all([
        rewatches.start(ref(randomUUID()), NOW),
        rewatches.start(ref(randomUUID()), NOW),
      ]);

      expect(outcomes.map(({ change }) => change).sort()).toEqual([
        REWATCH_CHANGE.ANOTHER_ACTIVE,
        REWATCH_CHANGE.DONE,
      ]);
    });

    it.each(['watching', 'planned', 'paused', 'dropped'] as const)(
      'refuses a %s show',
      async (state) => {
        await watchFirstTime(episodes.slice(0, 1), state);

        const { change } = await rewatches.start(ref(randomUUID()), NOW);

        expect(change).toBe(REWATCH_CHANGE.NOT_WATCHED);
        expect(await stateOf()).toBe(state);
      },
    );

    it('refuses a show outside the library, a movie and a show without aired episodes', async () => {
      const refusalFor = async (id: string) =>
        (await rewatches.start({ userId, mediaItemId: id, viewingId: randomUUID() }, NOW)).change;
      const movieId = await addTitle('movie');
      const emptyId = await addTitle('show');
      await states.upsert({ userId, mediaItemId: movieId, state: 'completed' });
      await states.upsert({ userId, mediaItemId: emptyId, state: 'completed' });

      expect(await refusalFor(mediaItemId)).toBe(REWATCH_CHANGE.NOT_WATCHED);
      expect(await refusalFor(movieId)).toBe(REWATCH_CHANGE.NOT_A_SHOW);
      expect(await refusalFor(emptyId)).toBe(REWATCH_CHANGE.NO_EPISODES);
    });

    it('refuses an id that belongs to another person', async () => {
      const owner = userId;
      await watchFirstTime();
      const taken = await start();
      userId = await addUser();
      await watchFirstTime();

      const { change } = await rewatches.start(ref(taken), NOW);

      expect(change).toBe(REWATCH_CHANGE.ID_TAKEN);
      expect(await stateOf()).toBe('completed');
      expect((await rewatches.findActive(owner, [mediaItemId])).get(mediaItemId)?.viewingId).toBe(
        taken,
      );
    });
  });

  describe('marking episodes', () => {
    it('marks the rewatch and leaves the first watch alone', async () => {
      await watchFirstTime();
      await start();
      const before = await firstWatches();

      const outcome = await watchAgain([episodes[0]]);

      expect(outcome).toEqual({ firstWatchEpisodeIds: [], transition: null });
      const rewatch = await rewatches.findProgress(userId, showId, NOW);
      expect(rewatch?.episodes.map(({ isWatched }) => isWatched)).toEqual([true, false, false]);
      expect(await firstWatches()).toEqual(before);
    });

    it('gives back everything when no rewatch is going on', async () => {
      await watchFirstTime(episodes.slice(0, 1), 'watching');

      expect(await watchAgain(episodes)).toEqual({
        firstWatchEpisodeIds: episodes,
        transition: null,
      });
    });

    it('gives back an episode that came out after the rewatch began', async () => {
      await watchFirstTime();
      await start();
      const fresh = await addEpisode(3, 1, NOW);

      const outcome = await watchAgain([episodes[0], fresh]);

      expect(outcome.firstWatchEpisodeIds).toEqual([fresh]);
      expect((await rewatches.findProgress(userId, showId, LATER))?.newEpisodeIds).toEqual([fresh]);
    });

    it('finishes the rewatch with its last episode', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain(episodes.slice(0, 2));

      const outcome = await watchAgain([episodes[2]]);

      expect(outcome.transition).toEqual({ previous: 'watching', current: 'completed' });
      expect(await stateOf()).toBe('completed');
      expect(await statusOf(viewingId)).toBe('finished');
      expect(await listed()).toEqual([
        [2, LATER],
        [1, FIRST_TIME],
      ]);
    });

    it('finishes once when the last two episodes are marked at once', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain([episodes[0]]);

      const outcomes = await Promise.all([watchAgain([episodes[1]]), watchAgain([episodes[2]])]);

      expect(outcomes.filter(({ transition }) => transition !== null)).toHaveLength(1);
      expect(await statusOf(viewingId)).toBe('finished');
    });

    it('catches up with a show that is still on air', async () => {
      await setStatus('Returning Series');
      await watchFirstTime(episodes, 'caught_up');
      await start();

      await watchAgain(episodes);

      expect(await stateOf()).toBe('caught_up');
    });

    it('goes on watching when a new episode is still unseen', async () => {
      await setStatus('Returning Series');
      await watchFirstTime(episodes, 'caught_up');
      const viewingId = await start();
      await addEpisode(3, 1, NOW);

      const outcome = await watchAgain(episodes);

      expect(await statusOf(viewingId)).toBe('finished');
      expect(outcome.transition).toBeNull();
      expect(await stateOf()).toBe('watching');
    });

    it('fills in the first watch of a show that was imported without episodes', async () => {
      await states.bulkImport(
        userId,
        [{ mediaItemId, state: 'completed', rating: null, watchedAt: FIRST_TIME }],
        false,
      );
      const airedSince = await addEpisode(3, 1, AIRED_AFTER_FIRST_TIME);
      await start();

      await watchAgain([...episodes, airedSince]);

      expect(await firstWatches()).toEqual(
        new Map([
          ...episodes.map((id) => [id, { at: FIRST_TIME, known: true }] as const),
          [airedSince, { at: FIRST_TIME, known: false }],
        ]),
      );
      expect(await stateOf()).toBe('completed');
    });

    it('keeps an unknown date of the first viewing unknown for its episodes', async () => {
      await states.bulkImport(
        userId,
        [{ mediaItemId, state: 'completed', rating: null, watchedAt: null }],
        false,
      );
      await start();

      await watchAgain(episodes);

      const dates = [...(await firstWatches()).values()].map(({ known }) => known);
      expect(dates).toEqual(episodes.map(() => false));
    });

    it('does not mix two people who watch the same show again', async () => {
      await watchFirstTime();
      await start();
      const strangerId = await addUser();
      await rewatches.markWatched({ userId: strangerId, mediaItemId, episodeIds: episodes }, LATER);

      const rewatch = await rewatches.findProgress(userId, showId, LATER);

      expect(rewatch?.episodes.some(({ isWatched }) => isWatched)).toBe(false);
    });
  });

  describe('taking a mark back', () => {
    it('clears the mark of a rewatch that is going on', async () => {
      await watchFirstTime();
      await start();
      await watchAgain([episodes[0]]);

      expect(await unwatch([episodes[0]])).toEqual({ firstWatchEpisodeIds: [], transition: null });

      const rewatch = await rewatches.findProgress(userId, showId, NOW);
      expect(rewatch?.episodes.some(({ isWatched }) => isWatched)).toBe(false);
      expect((await firstWatches()).size).toBe(3);
    });

    it('reopens the finished rewatch and keeps the first viewing', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain(episodes);

      const outcome = await unwatch([episodes[2]]);

      expect(outcome).toEqual({
        firstWatchEpisodeIds: [],
        transition: { previous: 'completed', current: 'watching' },
      });
      expect(await statusOf(viewingId)).toBe('active');
      expect(await listed()).toEqual([[1, FIRST_TIME]]);
      expect((await firstWatches()).size).toBe(3);

      await watchAgain([episodes[2]]);
      expect(await stateOf()).toBe('completed');
    });

    it('gives back the episodes once the rewatch was stopped', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await rewatches.stop(ref(viewingId), LATER);

      expect((await unwatch([episodes[0]])).firstWatchEpisodeIds).toEqual([episodes[0]]);
    });

    it('keeps the first viewing when a new episode is unmarked during a rewatch', async () => {
      await progress.markManyWatched(userId, episodes);
      await states.upsert({ userId, mediaItemId, state: 'completed' });
      await start();
      const fresh = await addEpisode(3, 1, NOW);
      await progress.markManyWatched(userId, [fresh]);

      await progress.markManyUnwatched(userId, [fresh]);

      expect(await listed()).toHaveLength(1);
    });
  });

  describe('stopping', () => {
    it('makes the show simply watched again and keeps the episodes seen', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain([episodes[0]]);

      const outcome = await rewatches.stop(ref(viewingId), LATER);

      expect(outcome.transition).toEqual({ previous: 'watching', current: 'completed' });
      expect(await stateOf()).toBe('completed');
      expect(await rewatches.findProgress(userId, showId, NOW)).toBeNull();
      expect(await listed()).toEqual([[1, FIRST_TIME]]);
      const kept = await client`select episode_id from user_viewing_episodes
        where viewing_id = ${viewingId} and watched_at is not null`;
      expect(kept).toHaveLength(1);
    });

    it('is safe to repeat', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await rewatches.stop(ref(viewingId), LATER);

      expect(await rewatches.stop(ref(viewingId), LATER)).toEqual({
        change: REWATCH_CHANGE.DONE,
        transition: null,
      });
      expect((await rewatches.stop(ref(randomUUID()), LATER)).change).toBe(
        REWATCH_CHANGE.NOT_FOUND,
      );
    });

    it('goes back to watching when a new season is still unseen', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await addEpisode(3, 1, NOW);

      await rewatches.stop(ref(viewingId), LATER);

      expect(await stateOf()).toBe('watching');
    });

    it.each([
      ['imported without episodes', [] as number[]],
      ['completed by hand with one episode marked', [0]],
    ])('returns a show %s to completed', async (_case, marked) => {
      await watchFirstTime([]);
      if (marked.length > 0) {
        await progress.markManyWatched(
          userId,
          marked.map((index) => episodes[index]),
        );
      }
      const stopped = await start();
      await rewatches.stop(ref(stopped), LATER);
      expect(await stateOf()).toBe('completed');

      const cancelled = await start();
      await rewatches.cancel(ref(cancelled), LATER);
      expect(await stateOf()).toBe('completed');
    });

    it('does not offer the first episode of an imported show on air once the rewatch ends', async () => {
      await setStatus('Returning Series');
      await watchFirstTime([]);

      const stopped = await start();
      await rewatches.stop(ref(stopped), LATER);
      expect(await stateOf()).toBe('completed');

      const cancelled = await start();
      await rewatches.cancel(ref(cancelled), LATER);
      expect(await stateOf()).toBe('completed');
      expect(await upNext.listCandidates(userId, LATER)).toEqual([]);
    });

    it('finishes a rewatch whose last unseen episode was dropped by TMDB', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain(episodes.slice(0, 2));
      await client`delete from episodes where id = ${episodes[2]}`;

      await rewatches.stop(ref(viewingId), LATER);

      expect(await statusOf(viewingId)).toBe('finished');
      expect(await listed()).toHaveLength(2);
    });

    it('goes on from the same place when the stop is undone', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain([episodes[0]]);
      await rewatches.stop(ref(viewingId), LATER);

      await start(viewingId);

      const rewatch = await rewatches.findProgress(userId, showId, NOW);
      expect(rewatch?.episodes.map(({ isWatched }) => isWatched)).toEqual([true, false, false]);
      expect(await stateOf()).toBe('watching');
    });

    it('leaves nothing behind when the start is undone', async () => {
      await watchFirstTime();
      const viewingId = await start();

      const outcome = await rewatches.cancel(ref(viewingId), LATER);

      expect(outcome.transition).toEqual({ previous: 'watching', current: 'completed' });
      expect(await statusOf(viewingId)).toBeUndefined();
      expect((await rewatches.cancel(ref(viewingId), LATER)).change).toBe(REWATCH_CHANGE.DONE);
    });

    it('does not cancel a finished rewatch', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain(episodes);

      await rewatches.cancel(ref(viewingId), LATER);

      expect(await statusOf(viewingId)).toBe('finished');
    });
  });

  describe('changes of the library during a rewatch', () => {
    it.each(['completed', 'caught_up', 'planned'] as const)(
      'ends when the show is set to %s by hand',
      async (state) => {
        await watchFirstTime();
        const viewingId = await start();

        await states.upsertWithGuard({ userId, mediaItemId, state }, () => undefined);

        expect(await statusOf(viewingId)).toBe('stopped');
      },
    );

    it('goes on through a pause and a rating', async () => {
      await watchFirstTime();
      const viewingId = await start();

      await states.updateStateIfIn(userId, mediaItemId, ['watching'], 'paused');
      await states.upsert({ userId, mediaItemId, state: 'paused', rating: 90 });

      expect(await statusOf(viewingId)).toBe('active');
      await watchAgain(episodes);
      expect(await stateOf()).toBe('completed');
    });

    it('is not ended by an import that overwrites the library', async () => {
      await watchFirstTime();
      const viewingId = await start();

      await states.bulkImport(
        userId,
        [{ mediaItemId, state: 'completed', rating: 80, watchedAt: FIRST_TIME }],
        true,
      );

      expect(await statusOf(viewingId)).toBe('active');
      expect(await states.findOne(userId, mediaItemId)).toMatchObject({
        state: 'watching',
        rating: 80,
      });
    });

    it('goes away together with the title', async () => {
      await watchFirstTime();
      const viewingId = await start();

      await states.delete(userId, mediaItemId);

      expect(await statusOf(viewingId)).toBeUndefined();
    });
  });

  describe('what the lists show', () => {
    it('counts the rewatch and continues it', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain([episodes[0]]);

      const entry = await states.findOneWithMedia(userId, mediaItemId);
      const [row] = await states.listWithMedia(userId, 10, 0, {
        states: ['watching'],
        withContinuePoint: true,
      });

      for (const item of [entry, row]) {
        expect(item).toMatchObject({
          rewatch: { viewingId, number: 2 },
          progressSummary: { watched: 1, total: 3 },
          continuePoint: { season: 1, episode: 2, episodeId: episodes[1] },
        });
      }
    });

    it('counts the first watch when there is no rewatch', async () => {
      await addEpisode(0, 1, AIRED);
      await addEpisode(2, 2, NEXT_WEEK);
      await watchFirstTime(episodes.slice(0, 2), 'watching');

      expect(await states.findOneWithMedia(userId, mediaItemId)).toMatchObject({
        rewatch: null,
        progressSummary: { watched: 2, total: 4 },
        continuePoint: { season: 2, episode: 1, episodeId: episodes[2] },
      });
    });

    it('offers the next episode of the rewatch and not the newer one', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await addEpisode(3, 1, NOW);
      await addEpisode(3, 2, NEXT_WEEK);

      const [fresh] = await upNext.listCandidates(userId, LATER);
      expect(fresh).toMatchObject({
        episode: { id: episodes[0], season: 1, episode: 1 },
        remainingAired: 3,
        nextAirDate: NEXT_WEEK,
        rewatch: { viewingId, number: 2 },
      });
      expect(fresh.lastWatchedAt).toBeInstanceOf(Date);

      await watchAgain([episodes[0]]);
      const [next] = await upNext.listCandidates(userId, LATER);
      expect(next).toMatchObject({
        episode: { id: episodes[1] },
        remainingAired: 2,
        lastWatchedAt: LATER,
      });
    });

    it('offers the next episode of a first watch as before', async () => {
      await watchFirstTime(episodes.slice(0, 1), 'watching');

      expect(await upNext.listCandidates(userId, NOW)).toEqual([
        expect.objectContaining({
          episode: expect.objectContaining({ id: episodes[1] }),
          remainingAired: 2,
          lastWatchedAt: FIRST_TIME,
          rewatch: null,
        }),
      ]);
    });

    it('numbers the third viewing', async () => {
      await watchFirstTime();
      await start();
      await watchAgain(episodes);

      const third = await start();

      expect((await rewatches.findActive(userId, [mediaItemId])).get(mediaItemId)).toEqual({
        viewingId: third,
        number: 3,
      });
      expect(await rewatches.findProgress(userId, showId, NOW)).toMatchObject({ number: 3 });
    });
  });

  describe('the history of a show', () => {
    const history = async () =>
      (await viewings.listHistory(userId, 20, 0, {})).map(({ viewing }) => viewing.number);

    const completedCount = () =>
      states.countWithMedia(userId, { states: ['completed'], withRewatchedShows: true });

    it('keeps the first viewing during a rewatch and adds the finished one', async () => {
      await watchFirstTime();
      const viewingId = await start();
      expect(await history()).toEqual([1]);
      expect(await completedCount()).toBe(1);

      await watchAgain(episodes);
      expect(await history()).toEqual([2, 1]);
      expect(await completedCount()).toBe(1);

      await viewings.remove(ref(viewingId));
      expect(await history()).toEqual([1]);
      expect(await stateOf()).toBe('completed');
    });

    it('does not show a stopped rewatch', async () => {
      await setStatus('Returning Series');
      await watchFirstTime(episodes, 'caught_up');
      const viewingId = await start();
      await rewatches.stop(ref(viewingId), LATER);

      expect(await history()).toEqual([]);
      expect(await completedCount()).toBe(0);
    });

    it('keeps the first viewing first whatever the dates are', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain(episodes);

      const change = await viewings.changeDate({ ...ref(viewingId), watchedAt: AIRED });

      expect(change).toBe(VIEWING_CHANGE.DONE);
      expect(await listed()).toEqual([
        [2, AIRED],
        [1, FIRST_TIME],
      ]);
    });

    it('does not delete the first viewing', async () => {
      await watchFirstTime();
      await start();
      await watchAgain(episodes);
      const first = (await viewings.listForTitle(userId, mediaItemId)).find(
        ({ number }) => number === 1,
      )!;

      expect(await viewings.remove(ref(first.id))).toBe(VIEWING_CHANGE.LAST_VIEWING);
      expect(await listed()).toHaveLength(2);
    });

    it('puts a deleted rewatch back together with its episodes', async () => {
      await watchFirstTime();
      const viewingId = await start();
      await watchAgain(episodes);
      await viewings.remove(ref(viewingId));

      const change = await viewings.add({
        ...ref(viewingId),
        watchedAt: LATER,
        dateKnown: true,
        isPast: true,
      });

      expect(change).toBe(VIEWING_CHANGE.DONE);
      expect(await listed()).toEqual([
        [2, LATER],
        [1, FIRST_TIME],
      ]);
      expect((await unwatch([episodes[0]])).firstWatchEpisodeIds).toEqual([]);
    });
  });

  describe('how far the person is', () => {
    const readProgress = () => progressReader.getProgress(userId, mediaItemId);

    it('has still finished an ended show during a rewatch', async () => {
      await watchFirstTime();
      await start();

      expect(await readProgress()).toEqual({ kind: 'show', season: 2, episode: 1, finished: true });
    });

    it('has finished an imported show during a rewatch', async () => {
      await setStatus('Returning Series');
      await watchFirstTime([], 'caught_up');
      await start();

      expect(await readProgress()).toMatchObject({ finished: true });
    });

    it('has not finished a show that is still on air', async () => {
      await setStatus('Returning Series');
      await watchFirstTime(episodes, 'caught_up');
      await start();

      expect(await readProgress()).toEqual({
        kind: 'show',
        season: 2,
        episode: 1,
        finished: false,
      });
    });
  });
});
