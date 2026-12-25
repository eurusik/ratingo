/**
 * Public API for user-media module.
 *
 * This is the ONLY entry point for other modules to import from user-media.
 *
 * @example
 * // ✅ Correct
 * import { UserMediaService, USER_MEDIA_STATE } from '../user-media/public';
 *
 * // ❌ Wrong - breaks module boundaries
 * import { UserMediaService } from '../user-media/application/user-media.service';
 */

// Domain entities
export {
  USER_MEDIA_STATE,
  USER_MEDIA_STATE_VALUES,
  USER_MEDIA_HISTORY_STATES,
  USER_MEDIA_WATCHLIST_STATES,
} from '../domain/entities/user-media-state.entity';
export type { UserMediaState } from '../domain/entities/user-media-state.entity';
export { USER_MEDIA_LIST_SORT } from '../domain/repositories/user-media-state.repository.interface';
export type {
  UserMediaListSort,
  UserMediaSummary,
} from '../domain/repositories/user-media-state.repository.interface';

// Domain events
export { UserMediaRatingChangedEvent } from '../domain/events/user-media-rating-changed.event';
export { UserMediaRatingsImportedEvent } from '../domain/events/user-media-ratings-imported.event';
export { UserMediaRemovedEvent } from '../domain/events/user-media-removed.event';
export { UserMediaStateChangedEvent } from '../domain/events/user-media-state-changed.event';

// Ports
export { MEDIA_PROGRESS_READER } from '../domain/ports/media-progress-reader.port';
export type {
  IMediaProgressReader,
  MediaProgress,
} from '../domain/ports/media-progress-reader.port';
export { RATING_SYNC_PORT } from '../domain/ports/rating-sync.port';
export type { IRatingSyncPort } from '../domain/ports/rating-sync.port';

export { LINK_PENDING_IMPORTS_SWEEP } from '../domain/ports/link-pending-imports-sweep.port';
export type { ILinkPendingImportsSweep } from '../domain/ports/link-pending-imports-sweep.port';

// Application services
export { UserMediaService } from '../application/user-media.service';
export { ResolveImportDispatcherPipeline } from '../application/pipelines/resolve-import-dispatcher.pipeline';
export { ResolveImportItemPipeline } from '../application/pipelines/resolve-import-item.pipeline';
export {
  LINK_PENDING_IMPORTS_DESCRIPTION,
  LINK_PENDING_IMPORTS_INTERVAL_MS,
  LINK_PENDING_IMPORTS_SCHEDULER_ID,
} from '../domain/constants/import-pending.constants';
