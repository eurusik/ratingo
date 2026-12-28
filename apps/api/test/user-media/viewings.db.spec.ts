import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { type UserMediaState } from '@/modules/user-media/domain/entities/user-media-state.entity';
import { VIEWING_CHANGE } from '@/modules/user-media/domain/repositories/viewing.repository.interface';
import type { FavoriteUpdatesQuery } from '@/modules/user-media/infrastructure/queries/favorite-updates.query';
import { DrizzleUserMediaStateRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-user-media-state.repository';
import { DrizzleViewingRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-viewing.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const FIRST_TIME = new Date('2020-05-01T20:00:00.000Z');
const SECOND_TIME = new Date('2022-06-02T20:00:00.000Z');
const THIRD_TIME = new Date('2024-07-03T20:00:00.000Z');

describeWithDatabase('viewings of a title on a migrated database', () => {
  let client: postgres.Sql;
  let states: DrizzleUserMediaStateRepository;
  let viewings: DrizzleViewingRepository;
  let userId: string;
  let movieId: string;

  async function addUser(): Promise<string> {
    const id = randomUUID();
    await client`insert into users (id, email, username, password_hash)
      values (${id}, ${`${id}@example.com`}, ${id.slice(0, 20)}, 'unused')`;
    addedUsers.push(id);
    return id;
  }

  async function addTitle(type: MediaType, title = 'Viewed'): Promise<string> {
    const id = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${id}, ${type}, ${Math.floor(Math.random() * 1_000_000_000)}, ${title}, ${`viewed-${id}`})`;
    addedTitles.push(id);
    return id;
  }

  const markWatched = (
    mediaItemId: string,
    watchedAt: Date,
    owner = userId,
    state: UserMediaState['state'] = 'completed',
    rating: number | null = null,
  ) => states.bulkImport(owner, [{ mediaItemId, state, rating, watchedAt }], false);

  async function watchAgain(watchedAt: Date, viewingId = randomUUID()): Promise<string> {
    await viewings.add({
      userId,
      mediaItemId: movieId,
      viewingId,
      watchedAt,
      dateKnown: true,
      isPast: false,
    });
    return viewingId;
  }

  const listed = async () =>
    (await viewings.listForTitle(userId, movieId)).map(({ number, watchedAt }) => [
      number,
      watchedAt,
    ]);

  const firstViewingIds = async (): Promise<string[]> => {
    const rows = await client`select id from user_viewings
      where user_id = ${userId} and media_item_id = ${movieId} and not is_rewatch`;
    return rows.map((row) => row.id as string);
  };

  const addedUsers: string[] = [];
  const addedTitles: string[] = [];

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 6, onnotice: () => undefined });
    const db = drizzle(client, { schema });
    states = new DrizzleUserMediaStateRepository(db, {} as FavoriteUpdatesQuery);
    viewings = new DrizzleViewingRepository(db);
  });

  beforeEach(async () => {
    userId = await addUser();
    movieId = await addTitle(MediaType.MOVIE);
  });

  afterAll(async () => {
    await client`delete from media_items where id in ${client(addedTitles)}`;
    await client`delete from users where id in ${client(addedUsers)}`;
    await client.end();
  });

  describe('watching a movie again', () => {
    it('adds a second viewing and keeps the first one', async () => {
      await markWatched(movieId, FIRST_TIME);
      await watchAgain(SECOND_TIME);

      expect(await listed()).toEqual([
        [2, SECOND_TIME],
        [1, FIRST_TIME],
      ]);
    });

    it('adds one viewing when the same request comes twice at once', async () => {
      await markWatched(movieId, FIRST_TIME);
      const viewingId = randomUUID();

      const changes = await Promise.all(
        [SECOND_TIME, THIRD_TIME].map((watchedAt) =>
          viewings.add({
            userId,
            mediaItemId: movieId,
            viewingId,
            watchedAt,
            dateKnown: true,
            isPast: false,
          }),
        ),
      );

      expect(changes).toEqual([VIEWING_CHANGE.DONE, VIEWING_CHANGE.DONE]);
      expect(await listed()).toHaveLength(2);
    });

    it('counts a rated movie as watched', async () => {
      await markWatched(movieId, FIRST_TIME, userId, 'planned', 80);

      await watchAgain(SECOND_TIME);

      expect(await listed()).toHaveLength(2);
    });

    it.each(['planned', 'watching'] as const)('refuses a %s movie', async (state) => {
      await markWatched(movieId, FIRST_TIME, userId, state);

      const change = await viewings.add({
        userId,
        mediaItemId: movieId,
        viewingId: randomUUID(),
        watchedAt: SECOND_TIME,
        dateKnown: true,
        isPast: false,
      });

      expect(change).toBe(VIEWING_CHANGE.NOT_WATCHED);
      expect(await listed()).toEqual([]);
    });

    it('refuses a movie outside the library', async () => {
      const change = await viewings.add({
        userId,
        mediaItemId: movieId,
        viewingId: randomUUID(),
        watchedAt: SECOND_TIME,
        dateKnown: true,
        isPast: false,
      });

      expect(change).toBe(VIEWING_CHANGE.NOT_WATCHED);
    });

    it('refuses a show', async () => {
      const showId = await addTitle(MediaType.SHOW);
      await markWatched(showId, FIRST_TIME);

      const change = await viewings.add({
        userId,
        mediaItemId: showId,
        viewingId: randomUUID(),
        watchedAt: SECOND_TIME,
        dateKnown: true,
        isPast: false,
      });

      expect(change).toBe(VIEWING_CHANGE.NOT_A_MOVIE);
      expect(await viewings.listForTitle(userId, showId)).toHaveLength(1);
    });

    it('refuses an id that belongs to another person and leaves that viewing alone', async () => {
      const strangerId = await addUser();
      await markWatched(movieId, FIRST_TIME, strangerId);
      const [strangers] = await viewings.listForTitle(strangerId, movieId);
      await markWatched(movieId, FIRST_TIME);

      const change = await viewings.add({
        userId,
        mediaItemId: movieId,
        viewingId: strangers.id,
        watchedAt: SECOND_TIME,
        dateKnown: true,
        isPast: false,
      });

      expect(change).toBe(VIEWING_CHANGE.ID_TAKEN);
      expect(await viewings.listForTitle(strangerId, movieId)).toEqual([strangers]);
      expect(await listed()).toHaveLength(1);
    });

    it('forgets every viewing when the movie is no longer watched', async () => {
      await markWatched(movieId, FIRST_TIME);
      await watchAgain(SECOND_TIME);

      await states.upsertWithGuard(
        { userId, mediaItemId: movieId, state: 'planned', rating: null },
        () => undefined,
      );

      expect(await listed()).toEqual([]);
    });
  });

  describe('changing a date', () => {
    it('numbers viewings by date and keeps the earliest one as the first', async () => {
      await markWatched(movieId, SECOND_TIME);
      const again = await watchAgain(THIRD_TIME);

      const change = await viewings.changeDate({
        userId,
        mediaItemId: movieId,
        viewingId: again,
        watchedAt: FIRST_TIME,
      });

      expect(change).toBe(VIEWING_CHANGE.DONE);
      expect(await listed()).toEqual([
        [2, SECOND_TIME],
        [1, FIRST_TIME],
      ]);
      expect(await firstViewingIds()).toEqual([again]);
    });

    it('makes an unknown date known', async () => {
      await states.bulkImport(
        userId,
        [{ mediaItemId: movieId, state: 'completed', rating: null, watchedAt: null }],
        false,
      );
      const [undated] = await viewings.listForTitle(userId, movieId);
      expect(undated.dateKnown).toBe(false);

      await viewings.changeDate({
        userId,
        mediaItemId: movieId,
        viewingId: undated.id,
        watchedAt: FIRST_TIME,
      });

      expect(await viewings.listForTitle(userId, movieId)).toEqual([
        { id: undated.id, number: 1, watchedAt: FIRST_TIME, dateKnown: true },
      ]);
    });

    it("does not touch another person's viewing", async () => {
      const strangerId = await addUser();
      await markWatched(movieId, FIRST_TIME, strangerId);
      await markWatched(movieId, FIRST_TIME);
      const [strangers] = await viewings.listForTitle(strangerId, movieId);

      const change = await viewings.changeDate({
        userId,
        mediaItemId: movieId,
        viewingId: strangers.id,
        watchedAt: SECOND_TIME,
      });

      expect(change).toBe(VIEWING_CHANGE.NOT_FOUND);
      expect(await viewings.listForTitle(strangerId, movieId)).toEqual([strangers]);
    });
  });

  describe('deleting a viewing', () => {
    it('removes only that viewing', async () => {
      await markWatched(movieId, FIRST_TIME);
      const again = await watchAgain(SECOND_TIME);

      const change = await viewings.remove({ userId, mediaItemId: movieId, viewingId: again });

      expect(change).toBe(VIEWING_CHANGE.DONE);
      expect(await listed()).toEqual([[1, FIRST_TIME]]);
    });

    it('makes the next viewing the first one', async () => {
      await markWatched(movieId, FIRST_TIME);
      const [first] = await viewings.listForTitle(userId, movieId);
      const second = await watchAgain(SECOND_TIME);
      await watchAgain(THIRD_TIME);

      await viewings.remove({ userId, mediaItemId: movieId, viewingId: first.id });

      expect(await listed()).toEqual([
        [2, THIRD_TIME],
        [1, SECOND_TIME],
      ]);
      expect(await firstViewingIds()).toEqual([second]);
    });

    it('keeps the only viewing', async () => {
      await markWatched(movieId, FIRST_TIME);
      const [only] = await viewings.listForTitle(userId, movieId);

      const change = await viewings.remove({ userId, mediaItemId: movieId, viewingId: only.id });

      expect(change).toBe(VIEWING_CHANGE.LAST_VIEWING);
      expect(await listed()).toHaveLength(1);
    });

    it('keeps one viewing when both are deleted at once', async () => {
      await markWatched(movieId, FIRST_TIME);
      await watchAgain(SECOND_TIME);
      const both = await viewings.listForTitle(userId, movieId);

      const changes = await Promise.all(
        both.map(({ id }) => viewings.remove({ userId, mediaItemId: movieId, viewingId: id })),
      );

      expect([...changes].sort()).toEqual([VIEWING_CHANGE.DONE, VIEWING_CHANGE.LAST_VIEWING]);
      expect(await listed()).toHaveLength(1);
      expect(await firstViewingIds()).toHaveLength(1);
    });

    it('succeeds for a viewing that is already gone', async () => {
      await markWatched(movieId, FIRST_TIME);

      const change = await viewings.remove({
        userId,
        mediaItemId: movieId,
        viewingId: randomUUID(),
      });

      expect(change).toBe(VIEWING_CHANGE.DONE);
      expect(await listed()).toHaveLength(1);
    });
  });

  describe('the history', () => {
    const historyOf = async (filters = {}, limit = 20, offset = 0) =>
      (await viewings.listHistory(userId, limit, offset, filters)).map(
        ({ mediaItemId, viewing }) => [mediaItemId, viewing.number],
      );

    it('has one row per viewing, by watch date', async () => {
      const otherId = await addTitle(MediaType.MOVIE);
      await markWatched(movieId, FIRST_TIME);
      await markWatched(otherId, SECOND_TIME);
      await watchAgain(THIRD_TIME);

      expect(await historyOf()).toEqual([
        [movieId, 2],
        [otherId, 1],
        [movieId, 1],
      ]);
      expect(await viewings.countHistory(userId, {})).toBe(3);
    });

    it('does not move a movie when its rating changes', async () => {
      const otherId = await addTitle(MediaType.MOVIE);
      await markWatched(movieId, FIRST_TIME);
      await markWatched(otherId, SECOND_TIME);

      await states.upsertWithGuard(
        { userId, mediaItemId: movieId, state: 'completed', rating: 90 },
        () => undefined,
      );

      const [, oldest] = await viewings.listHistory(userId, 20, 0, {});
      expect(oldest).toMatchObject({
        mediaItemId: movieId,
        rating: 90,
        viewing: { watchedAt: FIRST_TIME },
      });
    });

    it('pages through viewings of the same moment without repeats or gaps', async () => {
      await markWatched(movieId, FIRST_TIME);
      for (let index = 0; index < 5; index += 1) await watchAgain(SECOND_TIME);

      const pages = await Promise.all(
        [0, 2, 4].map((offset) => viewings.listHistory(userId, 2, offset, {})),
      );

      const ids = pages.flat().map(({ viewing }) => viewing.id);
      expect(new Set(ids).size).toBe(6);
      expect(pages.flat().map(({ viewing }) => viewing.number)).toEqual([6, 5, 4, 3, 2, 1]);
    });

    it('filters by type and by title', async () => {
      const showId = await addTitle(MediaType.SHOW, 'Chernobyl');
      const matrixId = await addTitle(MediaType.MOVIE, 'The Matrix');
      await markWatched(showId, FIRST_TIME);
      await markWatched(matrixId, SECOND_TIME);

      expect(await historyOf({ type: MediaType.SHOW })).toEqual([[showId, 1]]);
      expect(await historyOf({ search: 'matrix' })).toEqual([[matrixId, 1]]);
      expect(await viewings.countHistory(userId, { search: 'matrix' })).toBe(1);
    });

    it('leaves out titles that are not completed, deleted titles and other people', async () => {
      const strangerId = await addUser();
      const pausedId = await addTitle(MediaType.SHOW);
      const deletedId = await addTitle(MediaType.MOVIE);
      await markWatched(movieId, FIRST_TIME, strangerId);
      await markWatched(pausedId, FIRST_TIME);
      await states.updateStateIfIn(userId, pausedId, ['completed'], 'paused');
      await markWatched(deletedId, FIRST_TIME);
      await client`update media_items set deleted_at = now() where id = ${deletedId}`;

      expect(await historyOf()).toEqual([]);
      expect(await viewings.countHistory(userId, {})).toBe(0);
    });
  });
});
