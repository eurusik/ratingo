import { type ImageDto } from '@/common/dtos/image.dto';
import { type MediaType } from '@/common/enums/media-type.enum';

import { type ActiveRewatch } from '../entities/rewatch.entity';
import { type FinishedShowState, type UserMediaState } from '../entities/user-media-state.entity';

export interface UserMediaSummary {
  id: string;
  type: MediaType;
  title: string;
  slug: string;
  poster: ImageDto | null;
  releaseDate?: Date | null;
  qualityScore?: number | null;
  matchedAlternativeTitle?: string | null;
  searchRelevance?: number | null;
}

export interface ProgressSummary {
  watched: number;
  total: number;
}

export interface ContinuePoint {
  season: number;
  episode: number;
  episodeId: string;
  airDate: string | null;
  airedFrom: string | null;
}

export const USER_MEDIA_STATE_REPOSITORY = Symbol('USER_MEDIA_STATE_REPOSITORY');

export const USER_MEDIA_LIST_SORT = {
  RECENT: 'recent',
  RATING: 'rating',
  RELEASE_DATE: 'releaseDate',
} as const;
export type UserMediaListSort = (typeof USER_MEDIA_LIST_SORT)[keyof typeof USER_MEDIA_LIST_SORT];

export interface ListWithMediaOptions {
  ratedOnly?: boolean;
  states?: Array<UserMediaState['state']>;
  sort?: UserMediaListSort;
  type?: MediaType;
  withContinuePoint?: boolean;
  withRewatchedShows?: boolean;
  search?: string;
}

/**
 * Service-level input — state is optional (resolved by the service).
 */
export interface SetUserMediaStateInput {
  userId: string;
  mediaItemId: string;
  state?: UserMediaState['state'];
  rating?: number | null;
  progress?: {
    seasons?: Record<number, number>;
  } | null;
  notes?: string | null;
  stateImplied?: boolean;
}

/**
 * Repository-level payload — state is required (DB column is NOT NULL).
 */
export interface UpsertUserMediaStateData {
  userId: string;
  mediaItemId: string;
  state: UserMediaState['state'];
  rating?: number | null;
  progress?: {
    seasons?: Record<number, number>;
  } | null;
  notes?: string | null;
  stateImplied?: boolean;
}

export interface BulkImportResult {
  imported: number;
  skipped: number;
  plannedMediaItemIds: string[];
}

export interface UserMediaStats {
  moviesRated: number;
  showsRated: number;
  watchlistCount: number;
}

export interface FavoriteUpdatesOptions {
  ratingThreshold: number;
  daysBack: number;
  daysAhead: number;
  limit: number;
}

interface EpisodeInfo {
  seasonNumber: number;
  episodeNumber: number;
  title: string | null;
  airDate: Date | null;
  /** True when multiple episodes share the same air date (e.g. Netflix full-season drop). */
  isBatchRelease: boolean;
}

/**
 * A single item in the "Updates for Your Favorites" section.
 */
export interface FavoriteUpdateItem {
  mediaItemId: string;
  rating: number;
  mediaSummary: UserMediaSummary;
  latestEpisode: EpisodeInfo | null;
  nextEpisode: EpisodeInfo | null;
}

export interface IUserMediaStateRepository {
  upsert(data: UpsertUserMediaStateData): Promise<UserMediaState>;

  /**
   * Atomically reads the current row under a FOR UPDATE lock, passes it to
   * the guard callback, then performs the upsert — all inside a single DB
   * transaction.  The guard must throw (e.g. AppException) to abort.
   *
   * Use this instead of a separate findOne + upsert to eliminate the TOCTOU
   * race window between reading and writing.
   *
   * @param data   - Upsert payload (state must be fully resolved before calling)
   * @param guard  - Callback that receives the locked row (or null for new rows).
   *                 Throw to abort the transaction; return void to proceed.
   */
  upsertWithGuard(
    data: UpsertUserMediaStateData,
    guard: (existing: UserMediaState | null) => void | never,
  ): Promise<UserMediaState>;

  /**
   * Conditional update used to prevent TOCTOU races (issue #94, S-1).
   * Performs `UPDATE … WHERE state IN (fromStates) RETURNING *` atomically.
   *
   * @returns `{ previous, current }` on success, or `null` if the row does
   *   not exist or its state is not in `fromStates`.
   */
  updateStateIfIn(
    userId: string,
    mediaItemId: string,
    fromStates: ReadonlyArray<UserMediaState['state']>,
    toState: UserMediaState['state'],
  ): Promise<{ previous: UserMediaState['state']; current: UserMediaState } | null>;

  findOne(userId: string, mediaItemId: string): Promise<UserMediaState | null>;

  delete(userId: string, mediaItemId: string): Promise<void>;

  listByUser(userId: string, limit?: number, offset?: number): Promise<UserMediaState[]>;

  findManyByMediaIds(userId: string, mediaItemIds: string[]): Promise<UserMediaState[]>;

  getStats(userId: string): Promise<UserMediaStats>;

  listWithMedia(
    userId: string,
    limit?: number,
    offset?: number,
    options?: ListWithMediaOptions,
  ): Promise<
    Array<
      UserMediaState & {
        mediaSummary: UserMediaSummary;
        progressSummary?: ProgressSummary | null;
        continuePoint?: ContinuePoint | null;
        rewatch?: ActiveRewatch | null;
      }
    >
  >;

  /**
   * Lists "Continue" items with media summary.
   * Semantics: `progress IS NOT NULL`.
   */
  listContinueWithMedia(
    userId: string,
    limit?: number,
    offset?: number,
  ): Promise<Array<UserMediaState & { mediaSummary: UserMediaSummary }>>;

  findOneWithMedia(
    userId: string,
    mediaItemId: string,
  ): Promise<
    | (UserMediaState & {
        mediaSummary: UserMediaSummary;
        progressSummary?: ProgressSummary | null;
        continuePoint?: ContinuePoint | null;
        rewatch?: ActiveRewatch | null;
      })
    | null
  >;

  /** Counts with identical filters to {@link listWithMedia} — keep WHERE clauses in sync. */
  countWithMedia(userId: string, options?: ListWithMediaOptions): Promise<number>;

  /**
   * Activity feed: states that are in-progress or have progress.
   * Semantics: state = 'watching' OR progress IS NOT NULL.
   */
  listActivityWithMedia(
    userId: string,
    limit?: number,
    offset?: number,
    type?: MediaType,
  ): Promise<Array<UserMediaState & { mediaSummary: UserMediaSummary }>>;

  /** Counts with identical filters to {@link listActivityWithMedia} — keep WHERE clauses in sync. */
  countActivityWithMedia(userId: string, type?: MediaType): Promise<number>;

  /** Counts with identical filters to {@link listContinueWithMedia} — keep WHERE clauses in sync. */
  countContinueWithMedia(userId: string): Promise<number>;

  /** Finds all user states for a given media item with a specific state. */
  findByMediaAndState(
    mediaItemId: string,
    state: UserMediaState['state'],
  ): Promise<Array<{ userId: string }>>;

  bulkReturnToWatchingOnNewEpisode(
    mediaItemId: string,
    finishedState: FinishedShowState,
    asOf: Date,
  ): Promise<UserMediaState[]>;

  /** Lists highly-rated shows with recent or upcoming episodes. */
  listFavoriteUpdates(
    userId: string,
    options: FavoriteUpdatesOptions,
  ): Promise<FavoriteUpdateItem[]>;

  /**
   * Bulk upsert user media states. Used for CSV imports.
   *
   * When `overwrite` is false, existing entries are left untouched (INSERT … ON CONFLICT DO NOTHING).
   * When `overwrite` is true, the state is updated only when the incoming state has a higher
   * priority than the existing one (no-downgrade rule) and the rating is always overwritten.
   *
   * Processes items in batches of 500 to stay within Postgres parameter limits.
   *
   * `items` MUST NOT contain duplicate `mediaItemId`s — a multi-row
   * ON CONFLICT DO UPDATE cannot affect the same row twice.
   *
   * `plannedMediaItemIds` lists the items whose persisted state after the call is `planned`
   * (rows that were inserted, or updated and still planned). Rows skipped because a state
   * already exists are NOT included.
   */
  bulkImport(
    userId: string,
    items: Array<{
      mediaItemId: string;
      state: string;
      rating: number | null;
      notes?: string | null;
      watchedAt: Date | null;
    }>,
    overwrite: boolean,
  ): Promise<BulkImportResult>;
}
