import { type MediaType } from '@/common/enums/media-type.enum';

/**
 * Job names for ingestion queue.
 * Used by Producer (Controller) and Consumer (Worker).
 */
export enum IngestionJob {
  SYNC_MOVIE = 'sync-movie',
  SYNC_SHOW = 'sync-show',
  SYNC_NOW_PLAYING = 'sync-now-playing',
  SYNC_NEW_RELEASES = 'sync-new-releases',
  SYNC_UPCOMING_MOVIES = 'sync-upcoming-movies',
  REFRESH_UPCOMING_MOVIES = 'refresh-upcoming-movies',
  SYNC_ANTICIPATED_SHOWS = 'sync-anticipated-shows',
  UPDATE_NOW_PLAYING_FLAGS = 'update-now-playing-flags',
  SYNC_SNAPSHOTS = 'sync-snapshots',

  /** Dispatcher job: iterates over all media and queues item jobs */
  SYNC_SNAPSHOTS_DISPATCHER = 'sync-snapshots-dispatcher',

  /** Dispatcher job: fetches tracked show IDs and queues batch jobs */
  SYNC_TRACKED_SHOWS = 'sync-tracked-shows',
  /** Batch job: syncs a chunk of tracked shows with diff detection */
  SYNC_TRACKED_SHOW_BATCH = 'sync-tracked-show-batch',

  SAMPLE_RELEASE_SIGNALS = 'sample-release-signals',

  /** Dispatcher job: queues page jobs for trending movies and shows */
  SYNC_TRENDING_DISPATCHER = 'sync-trending-dispatcher',
  /** Page job: syncs one page of trending items */
  SYNC_TRENDING_PAGE = 'sync-trending-page',
  /** Stats job: syncs Trakt stats after all trending pages complete */
  SYNC_TRENDING_STATS = 'sync-trending-stats',

  /** @deprecated Use SYNC_TRENDING_DISPATCHER instead */
  SYNC_TRENDING_FULL = 'sync-trending-full',

  /** Dispatcher job: finds shows without IMDb ID and queues re-sync */
  BACKFILL_IMDB_DISPATCHER = 'backfill-imdb-dispatcher',
  /** Item job: fetches external IDs from TMDB for a single show. @queue backfill */
  BACKFILL_IMDB_ITEM = 'backfill-imdb-item',

  /** Dispatcher job: finds items without alternative titles and queues TMDB fetch */
  BACKFILL_ALT_TITLES_DISPATCHER = 'backfill-alt-titles-dispatcher',
  /** Item job: fetches alternative titles from TMDB for a single item. @queue backfill */
  BACKFILL_ALT_TITLES_ITEM = 'backfill-alt-titles-item',

  BACKFILL_EPISODE_DETAILS_DISPATCHER = 'backfill-episode-details-dispatcher',
  BACKFILL_EPISODE_DETAILS_ITEM = 'backfill-episode-details-item',
  SYNC_TMDB_CHANGES = 'sync-tmdb-changes',
  REFRESH_EPISODE_TEXTS_ITEM = 'refresh-episode-texts-item',
  ALIGN_SHOW_EPISODES_DISPATCHER = 'align-show-episodes-dispatcher',
  ALIGN_SHOW_EPISODES_ITEM = 'align-show-episodes-item',
  BACKFILL_EPISODE_ORIGINAL_TITLES_DISPATCHER = 'backfill-episode-original-titles-dispatcher',
  BACKFILL_EPISODE_ORIGINAL_TITLES_ITEM = 'backfill-episode-original-titles-item',
  BACKFILL_ENGLISH_TITLES_DISPATCHER = 'backfill-english-titles-dispatcher',
  BACKFILL_ENGLISH_TITLES_ITEM = 'backfill-english-titles-item',

  /** Dispatcher job: loads pending import items for a batch and queues per-item jobs. @queue backfill */
  RESOLVE_IMPORT_DISPATCHER = 'resolve-import-dispatcher',
  /** Item job: resolves a single pending import item via TMDB Find API, queues SYNC_MOVIE/SYNC_SHOW. @queue backfill */
  RESOLVE_IMPORT_ITEM = 'resolve-import-item',
  LINK_PENDING_IMPORTS = 'link-pending-imports',
  RECOVER_STUCK_IMPORTS = 'recover-stuck-imports',

  /** Dispatcher job: finds items without Rotten Tomatoes ratings and queues MDBList fetch. @queue ingestion */
  BACKFILL_MDBLIST_RATINGS_DISPATCHER = 'backfill-mdblist-ratings-dispatcher',
  /** Item job: fetches RT ratings (critics + audience) from MDBList. @queue ratings-backfill */
  BACKFILL_MDBLIST_RATINGS_ITEM = 'backfill-mdblist-ratings-item',

  SYNC_FOLLOWED_PEOPLE = 'sync-followed-people',
  SYNC_PERSON = 'sync-person',
  CLEANUP_PERSON_CREDITS = 'cleanup-person-credits',
  BACKFILL_PERSON_STUBS = 'backfill-person-stubs',
  BACKFILL_PERSON_DOCS = 'backfill-person-docs',

  REFRESH_TITLE = 'refresh-title',

  REFRESH_TITLE_CREDITS = 'refresh-title-credits',
  BACKFILL_TITLE_CREDITS_DISPATCHER = 'backfill-title-credits-dispatcher',

  BACKFILL_TITLE_STILLS_DISPATCHER = 'backfill-title-stills-dispatcher',
  BACKFILL_TITLE_STILLS_ITEM = 'backfill-title-stills-item',

  CHECK_OVERRIDES_DRIFT = 'check-overrides-drift',

  CLEAN_UNUSED_IMAGES = 'clean-unused-images',
}

export const UpcomingMoviesRefreshScope = {
  ALL: 'all',
  SOON: 'soon',
} as const;

export type UpcomingMoviesRefreshScopeType =
  (typeof UpcomingMoviesRefreshScope)[keyof typeof UpcomingMoviesRefreshScope];

export interface SyncMediaJobData {
  tmdbId: number;
  userRequested?: boolean;
}

export interface RefreshTitleJobData {
  type: MediaType;
  tmdbId: number;
}

export const TitleRefreshOutcome = {
  UPDATED: 'updated',
  NOT_ON_SOURCE: 'not_on_source',
} as const;

export type TitleRefreshOutcomeType =
  (typeof TitleRefreshOutcome)[keyof typeof TitleRefreshOutcome];

export interface RefreshTitleJobResult {
  outcome: TitleRefreshOutcomeType;
}

export interface RefreshTitleCreditsJobData {
  mediaItemId: string;
}

export interface BackfillTitleStillsJobData {
  mediaItemId: string;
  tmdbId: number;
  type: MediaType;
}

export interface BackfillEpisodeDetailsJobData {
  showId: string;
  tmdbId: number;
}

export interface RefreshEpisodeTextsJobData extends BackfillEpisodeDetailsJobData {
  changedSince: string;
}

export type AlignShowEpisodesJobData = BackfillEpisodeDetailsJobData;

export interface BackfillEnglishTitleJobData {
  mediaItemId: string;
  tmdbId: number;
  type: MediaType;
}

export interface BackfillEpisodeOriginalTitlesJobData extends BackfillEpisodeDetailsJobData {
  imdbId: string | null;
  titles: string[];
  firstAirYear: number | null;
  originalLanguage: string | null;
}
