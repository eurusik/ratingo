/**
 * Public API for ingestion module.
 *
 * This is the ONLY entry point for other modules to import from ingestion.
 *
 * @example
 * // ✅ Correct
 * import { MetadataProviderPort, NormalizedMedia } from '../ingestion/public';
 *
 * // ❌ Wrong - breaks module boundaries
 * import { NormalizedMedia } from '../ingestion/domain/models/normalized-media.model';
 */

// Ports (contracts for external providers)
export { MetadataProviderPort } from '../domain/ports/metadata-provider.port';

// Models (contract types — defined in shared/contracts, re-exported for existing consumers)
export type {
  NormalizedMedia,
  NormalizedEpisode,
  Credits,
  WatchProvidersMap,
} from '@/modules/shared/contracts';

// Episode alignment
export { PAIR_METHODS, type PairMethodType } from '../domain/constants/episode-alignment.constants';

// Interfaces
export type { ShowSyncDiff } from '../domain/interfaces/show-sync-diff.interface';

export { parseSeasonFromEpisodeKey } from '../domain/interfaces/show-sync-diff.interface';

// Constants (defined in shared/contracts, re-exported for existing consumers)
export {
  INGESTION_QUEUE,
  BACKFILL_QUEUE,
  RATINGS_BACKFILL_QUEUE,
  TITLE_CREDITS_QUEUE,
  IngestionJob,
  DEFAULT_INGESTION_JOB_OPTIONS,
} from '@/modules/shared/contracts';

// Domain events
export { MediaSyncedEvent } from '../domain/events/media-synced.event';
export { TitleCreditsRefreshedEvent } from '../domain/events/title-credits-refreshed.event';

// Job ID utilities
export { buildSyncMediaJobId } from '../domain/job-ids';
