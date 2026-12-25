import { randomUUID } from 'node:crypto';

import { and, eq, sql } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { episodeAiredBy } from '@/database/episode-airing-conditions';
import * as schema from '@/database/schema';
import { DrizzleShowRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-show.repository';
import { episodeAiredFrom } from '@/modules/shared/episode-airing';
import { AiringEpisodesRepository } from '@/modules/ingestion/infrastructure/repositories/airing-episodes.repository';
import { DrizzleShowStateAdapter } from '@/modules/user-actions/infrastructure/adapters/drizzle-show-state.adapter';
import { DrizzleEpisodeProgressRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-episode-progress.repository';
import { UpNextQuery } from '@/modules/user-media/infrastructure/queries/up-next.query';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const PREMIERE_MORNING = new Date('2026-12-25T09:35:00Z');
const PLACEHOLDER = new Date('2026-12-25T17:00:00Z');
const NEXT_WEEK = new Date('2027-01-03T17:00:00Z');

interface AirDateMarks {
  airDateDayOnly: boolean;
  replacesStoredAirDate: boolean;
}

const TVMAZE_WITH_TIME: AirDateMarks = { airDateDayOnly: false, replacesStoredAirDate: true };
const TVMAZE_WITHOUT_TIME: AirDateMarks = { airDateDayOnly: true, replacesStoredAirDate: true };
const TMDB_DAY: AirDateMarks = { airDateDayOnly: true, replacesStoredAirDate: false };

describeWithDatabase('episode airing on a migrated database', () => {
  const tag = randomUUID().slice(0, 8);
  const viewer = randomUUID();
  const mediaId = randomUUID();
  let client: postgres.Sql;
  let db: PostgresJsDatabase<typeof schema>;
  let progress: DrizzleEpisodeProgressRepository;

  async function syncEpisodes(
    airDate: Date,
    { airDateDayOnly, replacesStoredAirDate }: AirDateMarks,
  ): Promise<void> {
    const unusedQuery = {} as never;
    const shows = new DrizzleShowRepository(
      db,
      unusedQuery,
      unusedQuery,
      unusedQuery,
      unusedQuery,
      unusedQuery,
      unusedQuery,
      unusedQuery,
    );
    await db.transaction((tx) =>
      shows.upsertDetails(tx, mediaId, {
        totalSeasons: 1,
        seasons: [
          {
            number: 1,
            name: 'Season 1',
            episodeCount: 2,
            episodes: [
              {
                number: 1,
                title: 'The Boy Who Lived',
                airDate,
                airDateDayOnly,
                replacesStoredAirDate,
              },
              {
                number: 2,
                title: 'TBA',
                airDate: NEXT_WEEK,
                airDateDayOnly,
                replacesStoredAirDate,
              },
            ],
          },
        ],
      }),
    );
  }

  async function storedPremiere() {
    const [row] = await db
      .select({ airDate: schema.episodes.airDate, dayOnly: schema.episodes.airDateDayOnly })
      .from(schema.episodes)
      .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
      .where(and(eq(schema.shows.mediaItemId, mediaId), eq(schema.episodes.number, 1)));
    return row;
  }

  const airedIds = () => progress.findAiredRegularEpisodeIds(mediaId, PREMIERE_MORNING);

  beforeAll(async () => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    db = drizzle(client, { schema });
    progress = new DrizzleEpisodeProgressRepository(db);
    await client`insert into users (id, email, username)
      values (${viewer}, ${`viewer${tag}@example.test`}, ${`viewer${tag}`})`;
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaId}, 'show', ${820_000_000 + Math.floor(Math.random() * 1_000_000)}, 'Гаррі Поттер', ${`harri-potter-${tag}`})`;
    await client`insert into user_media_state (user_id, media_item_id, state)
      values (${viewer}, ${mediaId}, 'watching')`;
  });

  afterAll(async () => {
    await client`delete from media_items where id = ${mediaId}`;
    await client`delete from users where id = ${viewer}`;
    await client.end();
  });

  it('corrects a stored placeholder on the next sync and opens the premiere that morning', async () => {
    await syncEpisodes(PLACEHOLDER, TVMAZE_WITH_TIME);
    expect(await storedPremiere()).toEqual({ airDate: PLACEHOLDER, dayOnly: false });
    expect(await airedIds()).toEqual([]);

    await syncEpisodes(PLACEHOLDER, TVMAZE_WITHOUT_TIME);
    expect(await storedPremiere()).toEqual({ airDate: PLACEHOLDER, dayOnly: true });
    expect(await airedIds()).toHaveLength(1);
  });

  it('offers the premiere up next and keeps the following episode ahead', async () => {
    await syncEpisodes(PLACEHOLDER, TVMAZE_WITHOUT_TIME);

    const [item] = await new UpNextQuery(db).listCandidates(viewer, PREMIERE_MORNING);

    expect(item).toMatchObject({
      episode: { season: 1, episode: 1, airedFrom: new Date('2026-12-24T22:00:00Z') },
      remainingAired: 1,
      nextAirDate: NEXT_WEEK,
    });
  });

  it.each(['2026-12-25T08:00:00Z', '2026-12-25T12:00:00Z'])(
    'keeps the exact air time %s when TMDB sends only the day',
    async (exact) => {
      await syncEpisodes(new Date(exact), TVMAZE_WITH_TIME);
      await syncEpisodes(new Date('2026-12-25T12:00:00Z'), TMDB_DAY);

      expect(await storedPremiere()).toEqual({ airDate: new Date(exact), dayOnly: false });
    },
  );

  it('finds who started a release and samples its first episode', async () => {
    await syncEpisodes(PLACEHOLDER, TVMAZE_WITHOUT_TIME);
    const [{ tmdbId, episodeId }] = await db
      .select({ tmdbId: schema.mediaItems.tmdbId, episodeId: schema.episodes.id })
      .from(schema.episodes)
      .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
      .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
      .where(and(eq(schema.shows.mediaItemId, mediaId), eq(schema.episodes.number, 1)));
    const startedRelease = { mediaItemId: mediaId, season: 1, userIds: [viewer] };
    const showState = new DrizzleShowStateAdapter(db);

    expect(await showState.findUsersWhoStartedRelease({ ...startedRelease, episode: 1 })).toEqual(
      [],
    );
    await db.insert(schema.userEpisodeProgress).values({ userId: viewer, episodeId });
    expect(await showState.findUsersWhoStartedRelease({ ...startedRelease, episode: 1 })).toEqual([
      viewer,
    ]);
    expect(await showState.findUsersWhoStartedRelease({ ...startedRelease, episode: 2 })).toEqual(
      [],
    );
    await db
      .delete(schema.userEpisodeProgress)
      .where(eq(schema.userEpisodeProgress.userId, viewer));

    const airingEpisodes = new AiringEpisodesRepository(db);
    const airing = await airingEpisodes.findFirstOfEachRelease({
      tmdbIds: [tmdbId],
      from: new Date('2026-12-24T09:35:00Z'),
      to: new Date('2026-12-26T09:35:00Z'),
    });
    const release = { airDate: PLACEHOLDER, airDateDayOnly: true };
    expect(airing).toEqual([{ id: episodeId, tmdbId, season: 1, episode: 1, ...release }]);

    const sample = {
      episodeId,
      sampledAt: PREMIERE_MORNING,
      ...release,
      watchingNow: 27,
      watchers: null,
      plays: null,
    };
    await airingEpisodes.saveReleaseSamples([sample]);
    await airingEpisodes.saveReleaseSamples([sample]);
    expect(
      await db
        .select()
        .from(schema.episodeReleaseSamples)
        .where(eq(schema.episodeReleaseSamples.episodeId, episodeId)),
    ).toEqual([sample]);

    const countSamples = () =>
      db.$count(
        schema.episodeReleaseSamples,
        eq(schema.episodeReleaseSamples.episodeId, episodeId),
      );
    await airingEpisodes.deleteReleaseSamplesBefore(PREMIERE_MORNING);
    expect(await countSamples()).toBe(1);
    await airingEpisodes.deleteReleaseSamplesBefore(PLACEHOLDER);
    expect(await countSamples()).toBe(0);
  });

  it('follows TVMaze when it moves an episode by a day and has no air time', async () => {
    const moved = new Date('2026-12-26T17:00:00Z');
    await syncEpisodes(PLACEHOLDER, TVMAZE_WITH_TIME);
    await syncEpisodes(moved, TVMAZE_WITHOUT_TIME);

    expect(await storedPremiere()).toEqual({ airDate: moved, dayOnly: true });
  });

  it.each([
    ['2026-12-25T12:00:00Z', '2026-12-24T21:59:59Z', true],
    ['2026-12-25T12:00:00Z', '2026-12-24T22:00:00Z', true],
    ['2026-12-25T12:00:00Z', '2026-12-25T11:59:59Z', false],
    ['2026-12-25T12:00:00Z', '2026-12-25T12:00:00Z', null],
    ['2026-03-29T12:00:00Z', '2026-03-28T22:00:00Z', true],
  ])('agrees with the code for %s seen at %s with day-only %s', async (date, now, dayOnly) => {
    const airDate = new Date(date);
    const asOf = new Date(now);
    const airedFrom = episodeAiredFrom({ airDate, airDateDayOnly: dayOnly });

    const [row] = await db.execute<{ aired: boolean }>(
      sql`select ${episodeAiredBy(asOf, {
        airDate: sql`${airDate.toISOString()}::timestamp`,
        airDateDayOnly: sql`${dayOnly}::boolean`,
      })} as aired`,
    );

    expect(row.aired).toBe(airedFrom !== null && airedFrom <= asOf);
  });
});
