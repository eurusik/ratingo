import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { type WatchMark } from '@/modules/user-media/domain/entities/watch-stats.entity';
import { WatchStatsQuery } from '@/modules/user-media/infrastructure/queries/watch-stats.query';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const KYIV = 'Europe/Kyiv';
const OLD_PACIFIC = 'US/Pacific-New';
const EVENING = '2026-12-10T19:00:00.000Z';
const AFTER_KYIV_MIDNIGHT = '2026-12-10T22:30:00.000Z';
const SUMMER_AFTER_KYIV_MIDNIGHT = '2026-07-10T21:30:00.000Z';

describeWithDatabase('reading watch history for statistics on a migrated database', () => {
  let client: postgres.Sql;
  let query: WatchStatsQuery;
  let userId: string;
  const addedUsers: string[] = [];
  const addedTitles: string[] = [];

  async function addUser(): Promise<string> {
    const id = randomUUID();
    await client`insert into users (id, email, username, password_hash)
      values (${id}, ${`${id}@example.com`}, ${id.slice(0, 20)}, 'unused')`;
    addedUsers.push(id);
    return id;
  }

  async function addTitle(type: 'movie' | 'show', state = 'completed'): Promise<string> {
    const id = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${id}, ${type}, ${Math.floor(Math.random() * 1_000_000_000)}, 'Watched', ${`watched-${id}`})`;
    addedTitles.push(id);
    await client`insert into user_media_state (user_id, media_item_id, state)
      values (${userId}, ${id}, ${state})`;
    return id;
  }

  async function addMovie(runtime: number | null): Promise<string> {
    const id = await addTitle('movie');
    await client`insert into movies (media_item_id, runtime) values (${id}, ${runtime})`;
    return id;
  }

  async function addShow(
    runtimes: (number | null)[],
    seasonNumber = 1,
  ): Promise<{ id: string; episodes: string[] }> {
    const id = await addTitle('show', 'watching');
    const showId = randomUUID();
    const seasonId = randomUUID();
    await client`insert into shows (id, media_item_id) values (${showId}, ${id})`;
    await client`insert into seasons (id, show_id, number) values (${seasonId}, ${showId}, ${seasonNumber})`;
    const episodes = runtimes.map(() => randomUUID());
    for (const [index, episodeId] of episodes.entries()) {
      await client`insert into episodes (id, season_id, show_id, number, runtime)
        values (${episodeId}, ${seasonId}, ${showId}, ${index + 1}, ${runtimes[index]})`;
    }
    return { id, episodes };
  }

  async function watchEpisodes(
    episodeIds: string[],
    at: string,
    { isDateKnown = true, by = userId } = {},
  ): Promise<void> {
    for (const episodeId of episodeIds) {
      await client`insert into user_episode_progress (user_id, episode_id, watched_at, date_known)
        values (${by}, ${episodeId}, ${at}, ${isDateKnown})`;
    }
  }

  async function addViewing(
    mediaItemId: string,
    {
      at = null,
      isRewatch = false,
      status = 'finished',
      isDateKnown = true,
    }: { at?: string | null; isRewatch?: boolean; status?: string; isDateKnown?: boolean },
  ): Promise<string> {
    const id = randomUUID();
    await client`insert into user_viewings (id, user_id, media_item_id, is_rewatch, status, watched_at, date_known)
      values (${id}, ${userId}, ${mediaItemId}, ${isRewatch}, ${status}, ${at}, ${isDateKnown})`;
    return id;
  }

  const marks = async (): Promise<WatchMark[]> => (await query.readHistory(userId, KYIV)).marks;

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 4, onnotice: () => undefined });
    query = new WatchStatsQuery(drizzle(client, { schema }));
  });

  beforeEach(async () => {
    userId = await addUser();
  });

  afterAll(async () => {
    await client`delete from media_items where id in ${client(addedTitles)}`;
    await client`delete from users where id in ${client(addedUsers)}`;
    await client.end();
  });

  it('groups episodes marked with one tap and keeps the others apart', async () => {
    const show = await addShow([50, 40, 60]);
    await watchEpisodes(show.episodes.slice(0, 2), EVENING);
    await watchEpisodes([show.episodes[2]], AFTER_KYIV_MIDNIGHT);

    const read = (await marks()).sort((a, b) => a.day.localeCompare(b.day));

    expect(read).toEqual([
      {
        mediaItemId: show.id,
        type: 'show',
        day: '2026-12-10',
        isDayOnly: false,
        isDateKnown: true,
        isRepeat: false,
        count: 2,
        minutes: 90,
        untimed: 0,
      },
      expect.objectContaining({ day: '2026-12-11', count: 1, minutes: 60 }),
    ]);
  });

  it('puts a summer night on the day of the time zone', async () => {
    await addViewing(await addMovie(100), { at: SUMMER_AFTER_KYIV_MIDNIGHT });

    expect((await marks())[0].day).toBe('2026-07-11');
    const inLondon = await query.readHistory(userId, 'Europe/London');
    expect(inLondon.marks[0].day).toBe('2026-07-10');
  });

  it('reads a time zone by a name the database does not have', async () => {
    const [unknownToDatabase] =
      await client`select count(*)::int as count from pg_timezone_names where name = ${OLD_PACIFIC}`;
    expect(unknownToDatabase.count).toBe(0);
    await addViewing(await addMovie(120), { at: AFTER_KYIV_MIDNIGHT });

    const { marks: read } = await query.readHistory(userId, OLD_PACIFIC);

    expect(read).toEqual([expect.objectContaining({ day: '2026-12-10' })]);
  });

  it('recognises a date without a time and a date that is not known', async () => {
    const show = await addShow([50, 50]);
    await watchEpisodes([show.episodes[0]], '2026-12-10T00:00:00.000Z');
    await watchEpisodes([show.episodes[1]], EVENING, { isDateKnown: false });

    expect(await marks()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ isDayOnly: true, isDateKnown: true, day: '2026-12-10' }),
        expect.objectContaining({ isDayOnly: false, isDateKnown: false }),
      ]),
    );
  });

  it('fills a missing length with the average of the show', async () => {
    const show = await addShow([40, 51, null, 0]);
    await watchEpisodes(show.episodes.slice(2), EVENING);

    expect(await marks()).toEqual([expect.objectContaining({ count: 2, minutes: 92, untimed: 0 })]);
  });

  it('counts episodes and movies of unknown length without minutes', async () => {
    const show = await addShow([null, null]);
    await watchEpisodes(show.episodes, EVENING);
    await addViewing(await addMovie(null), { at: EVENING });
    await addViewing(await addMovie(0), { at: EVENING });

    expect(await marks()).toEqual([
      expect.objectContaining({ type: 'show', count: 2, minutes: 0, untimed: 2 }),
      expect.objectContaining({ type: 'movie', count: 1, minutes: 0, untimed: 1 }),
      expect.objectContaining({ type: 'movie', count: 1, minutes: 0, untimed: 1 }),
    ]);
  });

  it('counts every viewing of a movie', async () => {
    const movie = await addMovie(120);
    await addViewing(movie, { at: '2024-01-05T19:00:00.000Z', isDateKnown: false });
    await addViewing(movie, { at: EVENING, isRewatch: true });

    const { marks: read, rewatches } = await query.readHistory(userId, KYIV);

    expect(read).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ day: '2024-01-05', isRepeat: false, isDateKnown: false }),
        expect.objectContaining({ day: '2026-12-10', isRepeat: true, minutes: 120 }),
      ]),
    );
    expect(rewatches).toEqual([{ mediaItemId: movie, day: '2026-12-10', isDateKnown: true }]);
  });

  it.each(['active', 'stopped'])(
    'counts the episodes seen in an %s rewatch, not the show itself',
    async (status) => {
      const show = await addShow([50, 50]);
      await watchEpisodes(show.episodes, '2025-05-01T19:00:00.000Z');
      await addViewing(show.id, { at: '2025-05-01T19:00:00.000Z' });
      const rewatch = await addViewing(show.id, { isRewatch: true, status });
      await client`insert into user_viewing_episodes (viewing_id, episode_id, watched_at)
        values (${rewatch}, ${show.episodes[0]}, ${EVENING}), (${rewatch}, ${show.episodes[1]}, null)`;

      const { marks: read, rewatches } = await query.readHistory(userId, KYIV);

      expect(read).toHaveLength(2);
      expect(read).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ day: '2025-05-01', isRepeat: false, count: 2, minutes: 100 }),
          expect.objectContaining({ day: '2026-12-10', isRepeat: true, count: 1, minutes: 50 }),
        ]),
      );
      expect(rewatches).toEqual([]);
    },
  );

  describe('a show watched without marking its episodes', () => {
    const PREMIERE = '2020-01-01T00:00:00.000Z';

    async function airOn(episodeIds: string[], airDate: string, isDayOnly = false) {
      await client`update episodes set air_date = ${airDate}, air_date_day_only = ${isDayOnly}
        where id in ${client(episodeIds)}`;
    }

    it('counts all its episodes at the time of the viewing', async () => {
      const show = await addShow([50, 40, null]);
      await airOn(show.episodes, PREMIERE);
      await addViewing(show.id, { at: '2026-12-10T00:00:00.000Z' });

      expect(await marks()).toEqual([
        {
          mediaItemId: show.id,
          type: 'show',
          day: '2026-12-10',
          isDayOnly: false,
          isDateKnown: true,
          isRepeat: false,
          count: 3,
          minutes: 135,
          untimed: 0,
        },
      ]);
    });

    it('keeps an unknown date of the viewing unknown', async () => {
      const show = await addShow([50]);
      await airOn(show.episodes, PREMIERE);
      await addViewing(show.id, { at: EVENING, isDateKnown: false });

      expect(await marks()).toEqual([expect.objectContaining({ count: 1, isDateKnown: false })]);
    });

    it('leaves out episodes that came out later, have no date or are specials', async () => {
      const show = await addShow([50, 50, 50, 50, 50]);
      const [aired, sameKyivDay, later, , nextKyivDay] = show.episodes;
      await airOn([aired], PREMIERE);
      await airOn([sameKyivDay], '2026-12-11T00:00:00.000Z', true);
      await airOn([later], '2026-12-10T22:31:00.000Z');
      await airOn([nextKyivDay], '2026-12-12T00:00:00.000Z', true);
      await addViewing(show.id, { at: AFTER_KYIV_MIDNIGHT });
      const special = await addShow([30], 0);
      await airOn(special.episodes, PREMIERE);
      await addViewing(special.id, { at: EVENING });

      expect(await marks()).toEqual([expect.objectContaining({ mediaItemId: show.id, count: 2 })]);
    });

    it('counts only the marked episodes when they were marked by the viewing', async () => {
      const show = await addShow([50, 50]);
      await airOn(show.episodes, PREMIERE);
      await watchEpisodes([show.episodes[0]], EVENING);
      await addViewing(show.id, { at: EVENING });

      expect(await marks()).toEqual([expect.objectContaining({ count: 1, minutes: 50 })]);
    });

    it.each([
      ['a new episode', '2026-12-15T00:00:00.000Z'],
      ['one of the old episodes', PREMIERE],
    ])('keeps the rest when %s is marked later', async (_, airDate) => {
      const show = await addShow([50, 50, 50]);
      const [first, second, markedLater] = show.episodes;
      await airOn([first, second], PREMIERE);
      await airOn([markedLater], airDate);
      await addViewing(show.id, { at: EVENING });
      await watchEpisodes([markedLater], '2026-12-16T18:00:00.000Z');

      const read = (await marks()).sort((a, b) => a.day.localeCompare(b.day));

      expect(read).toEqual([
        expect.objectContaining({ day: '2026-12-10', count: 2 }),
        expect.objectContaining({ day: '2026-12-16', count: 1 }),
      ]);
    });

    it('does not take the marks of another person for its own', async () => {
      const show = await addShow([50, 50]);
      await airOn(show.episodes, PREMIERE);
      await addViewing(show.id, { at: EVENING });
      await watchEpisodes(show.episodes.slice(0, 1), EVENING, { by: await addUser() });

      expect(await marks()).toEqual([expect.objectContaining({ count: 2 })]);
    });
  });

  it('counts specials', async () => {
    const show = await addShow([30], 0);
    await watchEpisodes(show.episodes, EVENING);

    expect(await marks()).toEqual([expect.objectContaining({ count: 1, minutes: 30 })]);
  });

  it('leaves out titles removed from the catalog and other people', async () => {
    const show = await addShow([50]);
    const movie = await addMovie(120);
    await watchEpisodes(show.episodes, EVENING);
    await addViewing(movie, { at: EVENING });
    await addViewing(movie, { at: EVENING, isRewatch: true });
    await client`update media_items set deleted_at = now() where id in ${client([show.id, movie])}`;
    const kept = await addShow([50]);
    await watchEpisodes(kept.episodes, EVENING, { by: await addUser() });

    expect(await query.readHistory(userId, KYIV)).toEqual({ marks: [], rewatches: [] });
  });

  it('finds titles by id', async () => {
    const movie = await addMovie(120);

    const titles = await query.findTitles([movie, randomUUID()]);

    expect([...titles.keys()]).toEqual([movie]);
    expect(titles.get(movie)).toMatchObject({ type: 'movie', title: 'Watched', poster: null });
    expect(await query.findTitles([])).toEqual(new Map());
  });
});
