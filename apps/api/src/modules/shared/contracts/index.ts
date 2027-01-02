/**
 * Shared contracts: pure types, enums and constants used across module
 * boundaries (catalog, ingestion, catalog-policy, tmdb).
 *
 * Must stay dependency-free: no Nest, Drizzle, BullMQ or other module
 * imports (only `common/enums`). This breaks the catalog <-> ingestion
 * cycle and keeps it importable from any role (API or worker).
 */

export {
  INGESTION_QUEUE,
  BACKFILL_QUEUE,
  RATINGS_BACKFILL_QUEUE,
  USER_NOTIFICATIONS_QUEUE,
  TITLE_CREDITS_QUEUE,
  TITLE_CREDITS_JOB_OPTIONS,
  TITLE_REFRESH_QUEUE,
  TITLE_REFRESH_JOB_OPTIONS,
  DEFAULT_INGESTION_JOB_OPTIONS,
} from './queues';

export {
  IngestionJob,
  type BackfillEpisodeDetailsJobData,
  type RefreshEpisodeTextsJobData,
  type RefreshTitleCreditsJobData,
  type RefreshTitleJobData,
  type RefreshTitleJobResult,
  TitleRefreshOutcome,
  type TitleRefreshOutcomeType,
  type BackfillEnglishTitleJobData,
  type BackfillTitleStillsJobData,
  type BackfillEpisodeOriginalTitlesJobData,
  type SyncMediaJobData,
  type AlignShowEpisodesJobData,
  UpcomingMoviesRefreshScope,
  type UpcomingMoviesRefreshScopeType,
} from './ingestion-jobs';

export { ContentClassValues, type ContentClass } from './content-class';
export { MEDIA_CREDIT_KIND, type MediaCreditKind } from './media-credit-kind';
export type { TitleCreditsRefreshTarget } from './title-credits-refresh';
export { AGE_RATINGS, type AgeRating } from './age-rating';
export type { CheckedStill, StillEpisode, TitleStill } from './title-stills';

export type {
  NormalizedMedia,
  NormalizedVideo,
  NormalizedSeason,
  NormalizedEpisode,
  EpisodePlace,
  RenumberedEpisode,
  Credits,
  CastMember,
  CrewMember,
  FullCastCredit,
  FullCrewCredit,
  FullCreditPerson,
  FullCredits,
  WatchProvider,
  WatchProvidersMap,
} from './normalized-media';
export { SAME_AIRING_MAX_GAP_DAYS } from './episode-airing';

export {
  SOURCE_WRITES_PORT,
  type EpisodeTextChange,
  type SourceWritesPort,
  type TitleWrite,
  type WrittenSeasons,
} from './source-writes';

export {
  PERSON_CREDIT_TYPE,
  PERSON_FETCH_MODE,
  type NormalizedPerson,
  type NormalizedPersonCredit,
  type PersonFetchMode,
} from './normalized-person';

export {
  NOTIFY_PERSON_WORK_JOB,
  PERSON_WORK_NOTIFY_WINDOW_DAYS,
  type NotifyPersonWorkJobData,
} from './person-work-jobs';

export {
  BACKFILL_REVIEW_REPLY_NOTIFICATIONS_JOB,
  NOTIFY_REVIEW_REPLY_JOB,
  REVIEW_REPLY_BACKFILL_DEFAULTS,
  buildNotifyReviewReplyJobId,
  type BackfillReviewReplyNotificationsJobData,
  type NotifyReviewReplyJobData,
} from './review-reply-jobs';

export {
  NOTIFY_REVIEW_REACTION_JOB,
  buildNotifyReviewReactionJobId,
  type NotifyReviewReactionJobData,
} from './review-reaction-jobs';

export {
  REACTION_TARGET_KIND,
  REACTION_TYPE,
  REACTION_TYPE_VALUES,
  type ReactionTarget,
  type ReactionTargetKind,
  type ReactionType,
} from './review-reactions';

export { PAIR_METHODS, PairMethod, type PairMethodType } from './episode-pair-method';

export { WATCHERS_SNAPSHOT_RETENTION } from './watchers-snapshots';
