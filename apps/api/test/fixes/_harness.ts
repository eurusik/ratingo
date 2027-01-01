import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { MediaStubUpsertQuery } from '@/modules/catalog/infrastructure/queries/media-stub-upsert.query';
import { MediaUpsertQuery } from '@/modules/catalog/infrastructure/queries/media-upsert.query';
import { DrizzleMovieRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-movie.repository';
import { DrizzleShowRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-show.repository';
import { ChangedPageService } from '@/modules/fixes/application/services/changed-page.service';
import { DirectFixesService } from '@/modules/fixes/application/services/direct-fixes.service';
import { OverrideDriftService } from '@/modules/fixes/application/services/override-drift.service';
import { RevisionLogService } from '@/modules/fixes/application/services/revision-log.service';
import { SourceValuesService } from '@/modules/fixes/application/services/source-values.service';
import { StillFixesService } from '@/modules/fixes/application/services/still-fixes.service';
import { TitleImagesService } from '@/modules/fixes/application/services/title-images.service';
import { TrailerFixesService } from '@/modules/fixes/application/services/trailer-fixes.service';
import { FixField, type FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';
import type { EpisodeAddress } from '@/modules/fixes/domain/entities/episode-address.entity';
import type { TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';
import { captureAnchor } from '@/modules/fixes/domain/policies/episode-anchor.policy';
import type { SourceVideo } from '@/modules/fixes/domain/entities/trailer.entity';
import type { TitleImages } from '@/modules/fixes/domain/entities/title-image.entity';
import type { SavedChange } from '@/modules/fixes/domain/repositories/fix.repository.interface';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';
import { DrizzleSourceWritesAdapter } from '@/modules/fixes/infrastructure/adapters/drizzle-source-writes.adapter';
import { DrizzleFixRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-fix.repository';
import { DrizzleImageRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-image.repository';
import { DrizzleOverrideRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-override.repository';
import { DrizzleRevisionLogRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-revision-log.repository';
import { DrizzleStillRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-still.repository';
import { DrizzleTrailerRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-trailer.repository';
import { readCatalogTexts } from '@/modules/fixes/infrastructure/stores/catalog-texts.store';
import { EpisodeDetailsBackfillRepository } from '@/modules/ingestion/infrastructure/repositories/episode-details-backfill.repository';
import { EnglishTitlesRepository } from '@/modules/ingestion/infrastructure/repositories/english-titles.repository';
import { EpisodeOriginalTitlesRepository } from '@/modules/ingestion/infrastructure/repositories/episode-original-titles.repository';
import type { MediaUpsertOptions } from '@/modules/catalog/public';
import type { NormalizedMedia, RenumberedEpisode, TitleStill } from '@/modules/shared/contracts';

const NOW = new Date('2026-12-28T12:00:00Z');
const unused = {} as never;

export interface SentEpisode {
  number: number;
  original: string | null;
  title?: string;
  overview?: string | null;
  day?: string | null;
}

export type SentShow = Record<number, SentEpisode[]>;

export interface StoredEpisodeTexts {
  title: string | null;
  overview: string | null;
}

export function sent(
  number: number,
  original: string | null,
  rest: Omit<SentEpisode, 'number' | 'original'> = {},
): SentEpisode {
  return { number, original, day: `2026-01-0${number}`, ...rest };
}

export function at(episodeNumber: number, seasonNumber = 1): EpisodeAddress {
  return { seasonNumber, episodeNumber };
}

export class FixesDatabase {
  readonly db: PostgresJsDatabase<typeof schema>;
  readonly config = { keepsOurTexts: true };
  readonly drift: number[] = [];
  readonly resyncs: TitleIdentity[] = [];
  readonly refreshedPages: string[] = [];
  sourceImages: TitleImages = { poster: [], backdrop: [] };
  sourceStills: TitleStill[] = [];
  readonly titleImages: TitleImagesService;
  readonly stillFixes: StillFixesService;
  readonly trailerFixes: TrailerFixesService;
  readonly directFixes: DirectFixesService;
  readonly revisionLog: RevisionLogService;
  readonly driftCheck: OverrideDriftService;
  readonly stubs: MediaStubUpsertQuery;
  readonly episodeDetails: EpisodeDetailsBackfillRepository;
  readonly originalTitles: EpisodeOriginalTitlesRepository;
  readonly englishTitles: EnglishTitlesRepository;
  readonly sourceValues: SourceValuesService;
  readonly sourceWrites: DrizzleSourceWritesAdapter;
  mediaItemId = '';
  userId = '';
  tmdbId = 0;

  private readonly client: postgres.Sql;
  private readonly media: MediaUpsertQuery;
  private readonly createdMedia: string[] = [];
  private readonly otherPeople: string[] = [];

  constructor(url: string) {
    this.client = postgres(url, { max: 4 });
    this.db = drizzle(this.client, { schema });
    const clock = { now: () => NOW };
    const metrics = { recordDrift: (count: number) => void this.drift.push(count) };
    const resync = {
      requestResync: (title: TitleIdentity) => Promise.resolve(void this.resyncs.push(title)),
    };
    const languages = { listBlockedLanguages: () => Promise.resolve(['ru']) };
    this.sourceWrites = new DrizzleSourceWritesAdapter(
      this.db,
      this.config,
      clock,
      metrics,
      resync,
    );
    const overrides = new DrizzleOverrideRepository(this.db);
    const fixes = new DrizzleFixRepository(this.db);
    const pages = new ChangedPageService({
      invalidateMediaPage: (_, slug) => Promise.resolve(void this.refreshedPages.push(slug)),
    });
    this.titleImages = new TitleImagesService(
      new DrizzleImageRepository(this.db),
      { listImages: () => Promise.resolve(this.sourceImages) },
      languages,
    );
    this.trailerFixes = new TrailerFixesService(
      new DrizzleTrailerRepository(this.db),
      { findVideo: (key) => Promise.resolve({ name: `Video ${key}` }) },
      languages,
      pages,
      clock,
    );
    this.stillFixes = new StillFixesService(
      new DrizzleStillRepository(this.db),
      { listStills: () => Promise.resolve(this.sourceStills) },
      pages,
      clock,
    );
    this.directFixes = new DirectFixesService(fixes, this.titleImages, pages, clock);
    this.revisionLog = new RevisionLogService(
      new DrizzleRevisionLogRepository(this.db),
      fixes,
      pages,
      clock,
    );
    this.driftCheck = new OverrideDriftService(overrides, metrics, resync, this.config, clock);
    this.stubs = new MediaStubUpsertQuery(this.db, this.sourceWrites);
    this.episodeDetails = new EpisodeDetailsBackfillRepository(this.db, this.sourceWrites);
    this.originalTitles = new EpisodeOriginalTitlesRepository(this.db);
    this.englishTitles = new EnglishTitlesRepository(this.db, this.sourceWrites);
    this.sourceValues = new SourceValuesService(overrides);
    const shows = new DrizzleShowRepository(
      this.db,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
    );
    const movies = new DrizzleMovieRepository(
      this.db,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
    );
    this.media = new MediaUpsertQuery(
      this.db,
      { syncGenres: () => Promise.resolve() } as never,
      movies,
      shows,
      unused,
      this.sourceWrites,
    );
  }

  startShow(seasons: SentShow, over: Partial<NormalizedMedia> = {}): Promise<void> {
    return this.start(() => this.sync(seasons, over));
  }

  startMovie(over: Partial<NormalizedMedia> = {}): Promise<void> {
    return this.start(() => this.syncMovie(over));
  }

  syncMovie(over: Partial<NormalizedMedia> = {}): Promise<void> {
    return this.sync({}, { type: MediaType.MOVIE, title: 'Source movie', details: {}, ...over });
  }

  private async start(sync: () => Promise<void>): Promise<void> {
    this.tmdbId = Math.floor(Math.random() * 1_000_000_000);
    this.userId = randomUUID();
    this.config.keepsOurTexts = true;
    this.drift.length = 0;
    this.resyncs.length = 0;
    this.refreshedPages.length = 0;
    await this.client`insert into users (id, email, username)
      values (${this.userId}, ${`${this.userId}@example.test`}, ${`fixes_${this.userId}`})`;
    await sync();
    const [row] = await this.db
      .select({ id: schema.mediaItems.id })
      .from(schema.mediaItems)
      .where(eq(schema.mediaItems.tmdbId, this.tmdbId));
    this.mediaItemId = row.id;
    this.createdMedia.push(row.id);
  }

  sync(
    seasons: SentShow,
    over: Partial<NormalizedMedia> = {},
    renumberedEpisodes: RenumberedEpisode[] = [],
    options?: MediaUpsertOptions,
  ): Promise<void> {
    const numbers = Object.keys(seasons).map(Number);
    return this.media.execute(
      {
        type: MediaType.SHOW,
        externalIds: { tmdbId: this.tmdbId },
        title: 'Source show',
        overview: 'Source overview',
        slug: `source-show-${this.tmdbId}`,
        rating: 0,
        voteCount: 0,
        popularity: 0,
        isAdult: false,
        genres: [],
        credits: { cast: [], crew: [] },
        details: {
          totalSeasons: numbers.filter((number) => number > 0).length,
          renumberedEpisodes,
          seasons: numbers.map((number) => ({
            number,
            episodes: seasons[number].map((episode) => ({
              number: episode.number,
              title: episode.title ?? episode.original ?? `Episode ${episode.number}`,
              originalTitle: episode.original,
              overview: episode.overview,
              airDate: episode.day ? new Date(`${episode.day}T00:00:00Z`) : null,
              airDateDayOnly: true,
            })),
          })),
        },
        ...over,
      },
      options,
    );
  }

  refresh(
    seasons: SentShow,
    over: Partial<NormalizedMedia> = {},
    renumberedEpisodes: RenumberedEpisode[] = [],
  ): Promise<void> {
    return this.sync(seasons, over, renumberedEpisodes, { keepsEpisodesAiredBy: NOW });
  }

  async places(): Promise<string[]> {
    const rows = await this.client<{ place: string }[]>`
      select s.number || ':' || e.number as place from episodes e
      join seasons s on s.id = e.season_id join shows w on w.id = e.show_id
      where w.media_item_id = ${this.mediaItemId} order by s.number, e.number`;
    return rows.map(({ place }) => place);
  }

  async totals(): Promise<{ seasons: number | null; episodes: number | null }> {
    const { totalSeasons, totalEpisodes } = schema.shows;
    const [row] = await this.db
      .select({ seasons: totalSeasons, episodes: totalEpisodes })
      .from(schema.shows)
      .where(eq(schema.shows.mediaItemId, this.mediaItemId));
    return row;
  }

  stub(title: string | null, slug: string): Promise<{ id: string; slug: string }> {
    return this.stubs.execute({
      tmdbId: this.tmdbId,
      type: MediaType.SHOW,
      title,
      slug,
      ingestionStatus: IngestionStatus.IMPORTING,
    });
  }

  async publish(
    field: FixFieldType,
    value: string | null,
    address: EpisodeAddress | null = null,
  ): Promise<SavedChange | null> {
    const place = { mediaItemId: this.mediaItemId, address };
    const { anchor, texts, pictures, facts } = await this.directFixes.describe(place);
    const seen =
      [...texts, ...pictures, ...facts].find((text) => text.field === field)?.text ?? null;
    const saved = await this.directFixes.publish({
      place,
      anchor,
      changes: [{ field, seen, value }],
      clientKey: randomUUID(),
      actorId: this.userId,
    });
    return saved.at(0) ?? null;
  }

  async addPerson(): Promise<string> {
    const id = randomUUID();
    this.otherPeople.push(id);
    await this.client`insert into users (id, email, username)
      values (${id}, ${`${id}@example.test`}, ${`fixes_${id}`})`;
    return id;
  }

  async episode({ seasonNumber, episodeNumber }: EpisodeAddress): Promise<StoredEpisodeTexts> {
    const [row] = await this.client<StoredEpisodeTexts[]>`
      select e.title, e.overview from episodes e
      join seasons s on s.id = e.season_id join shows w on w.id = e.show_id
      where w.media_item_id = ${this.mediaItemId} and s.number = ${seasonNumber}
        and e.number = ${episodeNumber}`;
    return row;
  }

  async episodeId({ seasonNumber, episodeNumber }: EpisodeAddress): Promise<string> {
    const [row] = await this.client<{ id: string }[]>`
      select e.id from episodes e
      join seasons s on s.id = e.season_id join shows w on w.id = e.show_id
      where w.media_item_id = ${this.mediaItemId} and s.number = ${seasonNumber}
        and e.number = ${episodeNumber}`;
    return row.id;
  }

  async originalTitleOf(address: EpisodeAddress): Promise<string | null> {
    const [row] = await this.client<{ original_title: string | null }[]>`
      select original_title from episodes where id = ${await this.episodeId(address)}`;
    return row.original_title;
  }

  async propose(
    field: FixFieldType,
    proposedValue: string,
    address: EpisodeAddress,
    clientKey: string = randomUUID(),
  ): Promise<string> {
    const { seasonNumber, episodeNumber } = address;
    const { episodes } = await this.db.transaction((tx) =>
      readCatalogTexts(tx, this.mediaItemId, { withEpisodes: true }),
    );
    const [row] = await this.db
      .insert(schema.catalogFixes)
      .values({
        submissionId: randomUUID(),
        clientKey,
        authorId: this.userId,
        entityKind: 'episode',
        mediaItemId: this.mediaItemId,
        seasonNumber,
        episodeNumber,
        targetKey: `e:${this.mediaItemId}:${seasonNumber}:${episodeNumber}`,
        anchor: captureAnchor(address, episodes),
        field,
        op: 'set',
        proposedValue,
        baseOrigin: 'source',
        state: 'pending',
        reviewMode: 'pre',
      })
      .returning({ id: schema.catalogFixes.id });
    return row.id;
  }

  async fix(id: string): Promise<typeof schema.catalogFixes.$inferSelect> {
    const [row] = await this.db
      .select()
      .from(schema.catalogFixes)
      .where(eq(schema.catalogFixes.id, id));
    return row;
  }

  fixesOfPerson(): Promise<(typeof schema.catalogFixes.$inferSelect)[]> {
    return this.db
      .select()
      .from(schema.catalogFixes)
      .where(eq(schema.catalogFixes.authorId, this.userId))
      .orderBy(schema.catalogFixes.createdAt, schema.catalogFixes.id);
  }

  async title(): Promise<{ title: string; overview: string | null }> {
    const [row] = await this.db
      .select({ title: schema.mediaItems.title, overview: schema.mediaItems.overview })
      .from(schema.mediaItems)
      .where(eq(schema.mediaItems.id, this.mediaItemId));
    return row;
  }

  async mobileBackdrop(): Promise<string | null> {
    const [row] = await this.db
      .select({ path: schema.mediaItems.mobileBackdropPath })
      .from(schema.mediaItems)
      .where(eq(schema.mediaItems.id, this.mediaItemId));
    return row.path;
  }

  async shownPictures(): Promise<{ poster: string | null; backdrop: string | null }> {
    const { posterPath, backdropPath } = schema.mediaItems;
    const [row] = await this.db
      .select({ poster: posterPath, backdrop: backdropPath })
      .from(schema.mediaItems)
      .where(eq(schema.mediaItems.id, this.mediaItemId));
    return row;
  }

  async storedFacts() {
    const { releaseDate, releaseDateYearOnly, tagline, ageRating, updatedAt } = schema.mediaItems;
    const { theatricalReleaseDate, digitalReleaseDate, runtime } = schema.movies;
    const [row] = await this.db
      .select({
        releaseDate,
        releaseDateYearOnly,
        tagline,
        ageRating,
        updatedAt,
        theatricalReleaseDate,
        digitalReleaseDate,
        runtime,
      })
      .from(schema.mediaItems)
      .leftJoin(schema.movies, eq(schema.movies.mediaItemId, schema.mediaItems.id))
      .where(eq(schema.mediaItems.id, this.mediaItemId));
    return row;
  }

  async hiddenStills(): Promise<string[] | null> {
    const [row] = await this.db
      .select({ hidden: schema.mediaItems.hiddenStills })
      .from(schema.mediaItems)
      .where(eq(schema.mediaItems.id, this.mediaItemId));
    return row.hidden;
  }

  async hideStillsAround(hiddenStills: string[] | null): Promise<void> {
    await this.db
      .update(schema.mediaItems)
      .set({ hiddenStills })
      .where(eq(schema.mediaItems.id, this.mediaItemId));
  }

  async storedVideos(): Promise<{ videos: SourceVideo[] | null; source: SourceVideo[] | null }> {
    const { videos, sourceVideos } = schema.mediaItems;
    const [row] = await this.db
      .select({ videos, source: sourceVideos })
      .from(schema.mediaItems)
      .where(eq(schema.mediaItems.id, this.mediaItemId));
    return row;
  }

  async writeVideosAround(videos: SourceVideo[]): Promise<void> {
    await this.db
      .update(schema.mediaItems)
      .set({ videos })
      .where(eq(schema.mediaItems.id, this.mediaItemId));
  }

  chosenImages(): Promise<(typeof schema.catalogImages.$inferSelect)[]> {
    return this.db
      .select()
      .from(schema.catalogImages)
      .where(eq(schema.catalogImages.mediaItemId, this.mediaItemId))
      .orderBy(schema.catalogImages.path);
  }

  async showPosterAround(posterPath: string): Promise<void> {
    await this.db
      .update(schema.mediaItems)
      .set({ posterPath })
      .where(eq(schema.mediaItems.id, this.mediaItemId));
  }

  async names(): Promise<{ originalTitle: string | null; englishTitle: string | null }> {
    const { originalTitle, englishTitle } = schema.mediaItems;
    const [row] = await this.db
      .select({ originalTitle, englishTitle })
      .from(schema.mediaItems)
      .where(eq(schema.mediaItems.id, this.mediaItemId));
    return row;
  }

  async writeRuntimeAround(runtime: number): Promise<void> {
    await this.db
      .update(schema.movies)
      .set({ runtime })
      .where(eq(schema.movies.mediaItemId, this.mediaItemId));
  }

  async renameAround(originalTitle: string): Promise<void> {
    await this.db
      .update(schema.mediaItems)
      .set({ originalTitle })
      .where(eq(schema.mediaItems.id, this.mediaItemId));
  }

  overrides(): Promise<(typeof schema.catalogOverrides.$inferSelect)[]> {
    return this.db
      .select()
      .from(schema.catalogOverrides)
      .where(eq(schema.catalogOverrides.mediaItemId, this.mediaItemId))
      .orderBy(schema.catalogOverrides.createdAt, schema.catalogOverrides.id);
  }

  async override(value: string): Promise<typeof schema.catalogOverrides.$inferSelect> {
    const row = (await this.overrides()).find((candidate) => candidate.value === value);
    if (!row) throw new Error(`No override with ${value}`);
    return row;
  }

  revisions(overrideId: string): Promise<(typeof schema.catalogRevisions.$inferSelect)[]> {
    return this.db
      .select()
      .from(schema.catalogRevisions)
      .where(eq(schema.catalogRevisions.overrideId, overrideId))
      .orderBy(schema.catalogRevisions.seq);
  }

  async writeAround(address: EpisodeAddress, overview: string): Promise<void> {
    const id = await this.episodeId(address);
    await this.client`update episodes set overview = ${overview} where id = ${id}`;
  }

  async setAirInstant(address: EpisodeAddress, airDate: Date): Promise<void> {
    await this.db
      .update(schema.episodes)
      .set({ airDate, airDateDayOnly: false })
      .where(eq(schema.episodes.id, await this.episodeId(address)));
  }

  async softDelete(): Promise<void> {
    await this.db
      .update(schema.mediaItems)
      .set({ deletedAt: NOW })
      .where(eq(schema.mediaItems.id, this.mediaItemId));
  }

  async fillOverrides(toOverview: (episodeNumber: number) => string): Promise<void> {
    const { episodes } = await this.db.transaction((tx) =>
      readCatalogTexts(tx, this.mediaItemId, { withEpisodes: true }),
    );
    for (const { seasonNumber, episodeNumber } of episodes) {
      const address = { seasonNumber, episodeNumber };
      await this.db.insert(schema.catalogOverrides).values({
        entityKind: 'episode',
        mediaItemId: this.mediaItemId,
        ...address,
        targetKey: toTargetKey(this.mediaItemId, address),
        anchor: captureAnchor(address, episodes),
        field: FixField.EPISODE_OVERVIEW,
        op: 'set',
        value: toOverview(episodeNumber),
        sourceValue: `Text ${episodeNumber - 1}`,
        onSourceChange: 'keep_ours',
        state: 'active',
      });
      await this.writeAround(address, toOverview(episodeNumber));
    }
  }

  async watch(address: EpisodeAddress): Promise<void> {
    await this.client`insert into user_media_state (user_id, media_item_id, state)
      values (${this.userId}, ${this.mediaItemId}, 'watching') on conflict do nothing`;
    await this.client`insert into user_episode_progress (user_id, episode_id)
      values (${this.userId}, ${await this.episodeId(address)})`;
  }

  async clean(): Promise<void> {
    for (const id of this.createdMedia.splice(0)) {
      await this.client`delete from media_items where id = ${id}`;
    }
    for (const id of [this.userId, ...this.otherPeople.splice(0)].filter(Boolean)) {
      await this.client`delete from users where id = ${id}`;
    }
  }

  close(): Promise<void> {
    return this.client.end({ timeout: 2 });
  }
}
