import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { MediaType } from '@/common/enums/media-type.enum';
import { ShowStatus } from '@/common/enums/show-status.enum';
import * as schema from '@/database/schema';
import { DrizzleShowRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-show.repository';
import { EpisodeAlignmentService } from '@/modules/ingestion/application/services/episode-alignment.service';
import { EpisodeMergeService } from '@/modules/ingestion/application/services/episode-merge.service';
import { SeasonLayoutService } from '@/modules/ingestion/application/services/season-layout.service';
import { type TmdbEpisodeSourcesService } from '@/modules/ingestion/application/services/tmdb-episode-sources.service';
import { TvMazeEnrichmentService } from '@/modules/ingestion/application/services/tvmaze-enrichment.service';
import {
  type NormalizedMedia,
  type NormalizedSeason,
} from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  type SeasonSize,
  tmdbSeasonEpisodes,
  tvMazeSchedule,
} from '@/modules/ingestion/domain/season-layout.testing';
import { EpisodeAlignmentRepository } from '@/modules/ingestion/infrastructure/repositories/episode-alignment.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const PREMIERE = new Date('2017-05-02T12:00:00Z');
const NOW = new Date('2026-12-29T12:00:00Z');

function seasons(...episodes: number[]): SeasonSize[] {
  return episodes.map((count, index) => ({ season: index + 1, episodes: count }));
}

describeWithDatabase('a show that TVMaze and TMDB split differently on a migrated database', () => {
  let client: postgres.Sql;
  let userId: string;
  let mediaItemId: string;
  let tmdbId: number;

  async function sync(tvMaze: SeasonSize[], tmdb: SeasonSize[]): Promise<void> {
    const db = drizzle(client, { schema });
    const unused = {} as never;
    const clock = { now: () => NOW };
    const tmdbEpisodes = tmdbSeasonEpisodes(tmdb, PREMIERE);
    const fetched = { episodes: tmdbEpisodes, failedSeasons: [] };
    const tmdbSources = {
      fetchLocalized: () => Promise.resolve(fetched),
      fetchEnglish: () => Promise.resolve(fetched),
    } as unknown as TmdbEpisodeSourcesService;
    const alignments = new EpisodeAlignmentRepository(db);
    const enrichment = new TvMazeEnrichmentService(
      {
        getEpisodesByImdbId: () => Promise.resolve(tvMazeSchedule(tvMaze, PREMIERE)),
        getEpisodesByShowName: () => Promise.resolve([]),
      },
      new SeasonLayoutService(tmdbSources, alignments, clock),
    );
    const merging = new EpisodeMergeService(
      new EpisodeAlignmentService(
        tmdbSources,
        alignments,
        { recordCoverage: () => undefined },
        clock,
        { add: () => Promise.resolve() } as never,
      ),
      tmdbSources,
      clock,
      { findStoredOriginals: () => Promise.resolve([]) } as never,
    );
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
    const media: NormalizedMedia = {
      type: MediaType.SHOW,
      title: 'Split Show',
      slug: `split-${mediaItemId}`,
      externalIds: { tmdbId, imdbId: 'tt0000001' },
      popularity: 1,
      rating: 1,
      voteCount: 1,
      isAdult: false,
      genres: [],
      credits: { cast: [], crew: [] },
      details: {
        status: ShowStatus.ENDED,
        totalSeasons: tmdb.length,
        seasons: tmdb.map(({ season, episodes }): NormalizedSeason => ({
          number: season,
          airDate: tmdbEpisodes.get(season)?.[0].airDate,
          episodeCount: episodes,
          episodes: [],
        })),
      },
    };

    const { media: merged, alignment } = await merging.merge(
      await enrichment.enrich(media),
      MediaType.SHOW,
    );
    await db.transaction((tx) => shows.upsertDetails(tx, mediaItemId, merged.details ?? {}));
    if (alignment) await merging.saveAlignment(tmdbId, alignment);
  }

  async function store(sizes: SeasonSize[], watched = false): Promise<void> {
    const [{ id: showId }] =
      await client`select id from shows where media_item_id = ${mediaItemId}`;
    for (const season of new Set(sizes.map((size) => size.season))) {
      await client`insert into seasons (id, show_id, number)
        values (${randomUUID()}, ${showId}, ${season}) on conflict do nothing`;
    }
    for (const episode of tvMazeSchedule(sizes, PREMIERE)) {
      const [{ id: episodeId }] = await client`
        insert into episodes (season_id, show_id, number, title, air_date)
        select id, ${showId}, ${episode.number}, ${episode.title}, ${episode.airDate?.toISOString() ?? null}::timestamptz
        from seasons where show_id = ${showId} and number = ${episode.seasonNumber} returning id`;
      if (watched) {
        await client`insert into user_episode_progress (user_id, episode_id)
          values (${userId}, ${episodeId})`;
      }
    }
  }

  async function storedSizes(): Promise<number[][]> {
    const rows = await client`
      select se.number as season, count(e.id)::int as episodes, count(p.episode_id)::int as watched
      from seasons se join shows s on s.id = se.show_id
      left join episodes e on e.season_id = se.id
      left join user_episode_progress p on p.episode_id = e.id
      where s.media_item_id = ${mediaItemId} group by se.number order by se.number`;
    return rows.map(({ season, episodes, watched }) => [season, episodes, watched]);
  }

  async function watchedTitles(): Promise<string[]> {
    const rows = await client`
      select e.title from user_episode_progress p join episodes e on e.id = p.episode_id
      where p.user_id = ${userId} order by e.air_date`;
    return rows.map(({ title }) => title);
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 2 });
  });

  beforeEach(async () => {
    userId = randomUUID();
    mediaItemId = randomUUID();
    tmdbId = Math.floor(Math.random() * 1_000_000_000);
    await client`insert into users (id, email, username, password_hash)
      values (${userId}, ${`${userId}@example.com`}, ${userId.slice(0, 20)}, 'unused')`;
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'show', ${tmdbId}, 'Split Show', ${`split-${mediaItemId}`})`;
    await client`insert into shows (id, media_item_id) values (${randomUUID()}, ${mediaItemId})`;
  });

  afterEach(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id = ${userId}`;
  });

  afterAll(async () => {
    await client.end({ timeout: 2 });
  });

  it('brings back the lost episodes and keeps them on the next sync', async () => {
    await store(seasons(24), true);

    await sync(seasons(24, 13, 13, 13), seasons(63));
    const restored = await storedSizes();
    await sync(seasons(24, 13, 13, 13), seasons(63));

    expect(restored).toEqual([
      [1, 24, 24],
      [2, 13, 0],
      [3, 13, 0],
      [4, 13, 0],
    ]);
    await expect(storedSizes()).resolves.toEqual(restored);
    const [show] = await client`select total_seasons, total_episodes from shows
      where media_item_id = ${mediaItemId}`;
    expect(show).toEqual({ total_seasons: 4, total_episodes: 63 });
  });

  it('leaves watch marks on the same episodes', async () => {
    const tvMaze = [
      { season: 1, episodes: 15 },
      { season: 3, episodes: 8 },
      { season: 4, episodes: 8 },
      { season: 5, episodes: 10 },
    ];
    await store(tvMaze, true);
    const before = await watchedTitles();

    await sync(tvMaze, seasons(15, 16, 10));

    await expect(storedSizes()).resolves.toEqual([
      [1, 15, 15],
      [3, 8, 8],
      [4, 8, 8],
      [5, 10, 10],
    ]);
    await expect(watchedTitles()).resolves.toEqual(before);
  });

  it('takes watch marks along when the show moves to the TMDB seasons', async () => {
    const tvMaze = [
      { season: 1, episodes: 10 },
      { season: 2, episodes: 10, firstEpisode: 131 },
      { season: 3, episodes: 10, firstEpisode: 141 },
    ];
    await store(tvMaze, true);
    const before = await watchedTitles();

    await sync(tvMaze, seasons(10, 120, 10, 10));
    const moved = await storedSizes();
    await sync(tvMaze, seasons(10, 120, 10, 10));

    expect(moved).toEqual([
      [1, 10, 10],
      [2, 120, 0],
      [3, 10, 10],
      [4, 10, 10],
    ]);
    await expect(storedSizes()).resolves.toEqual(moved);
    await expect(watchedTitles()).resolves.toEqual(before);
  });

  it.each([
    ['only there', false],
    ['in both copies', true],
  ])(
    'removes duplicates stored under years and watched %s, with every mark kept (Naruto, TMDB 46260)',
    async (_name, watchedTwice) => {
      const years = [
        { season: 2002, episodes: 13 },
        { season: 2003, episodes: 51 },
        { season: 2004, episodes: 36 },
      ];
      await store(seasons(52, 48), watchedTwice);
      await store(years, true);
      const before = [...new Set(await watchedTitles())];

      await sync(years, seasons(52, 48));
      const merged = await storedSizes();
      await sync(years, seasons(52, 48));

      expect(merged).toEqual([
        [1, 52, 52],
        [2, 48, 48],
      ]);
      await expect(storedSizes()).resolves.toEqual(merged);
      await expect(watchedTitles()).resolves.toEqual(before);
    },
  );

  it('counts an episode seen only in a rewatch as watched', async () => {
    await store(seasons(2));
    const viewingId = randomUUID();
    const episodes = await client`select e.id, e.number from episodes e
      join shows s on s.id = e.show_id where s.media_item_id = ${mediaItemId} order by e.number`;
    await client`insert into user_media_state (user_id, media_item_id, state)
      values (${userId}, ${mediaItemId}, 'completed')`;
    await client`insert into user_viewings (id, user_id, media_item_id, is_rewatch, status)
      values (${viewingId}, ${userId}, ${mediaItemId}, true, 'active')`;
    await client`insert into user_viewing_episodes (viewing_id, episode_id, watched_at)
      values (${viewingId}, ${episodes[0].id}, now()), (${viewingId}, ${episodes[1].id}, null)`;

    const placed = await new EpisodeAlignmentRepository(
      drizzle(client, { schema }),
    ).findPlacedEpisodes(tmdbId);

    expect(
      placed.sort((a, b) => a.number - b.number).map(({ number, watched }) => [number, watched]),
    ).toEqual([
      [1, true],
      [2, false],
    ]);
  });
});
