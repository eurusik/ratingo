/**
 * Public API for catalog module.
 *
 * This is the ONLY entry point for other modules to import from catalog.
 * Do NOT import directly from domain/ or infrastructure/ folders.
 *
 * @example
 * // ✅ Correct
 * import { IMediaRepository, MEDIA_REPOSITORY } from '../catalog/public';
 *
 * // ❌ Wrong - breaks module boundaries
 * import { IMediaRepository } from '../catalog/domain/repositories/media.repository.interface';
 */

// Repository tokens (runtime values)
export { MEDIA_REPOSITORY } from '../domain/repositories/media.repository.interface';
export {
  MEDIA_CREDITS_REPOSITORY,
  type ITitleCreditsRefreshStore,
} from '../domain/repositories/media-credits.repository.interface';
export {
  TITLE_STILLS_REPOSITORY,
  type ITitleStillsStore,
} from '../domain/repositories/title-stills.repository.interface';
export type { StillsOwner } from '../domain/types/title-stills.types';
export { MOVIE_REPOSITORY } from '../domain/repositories/movie.repository.interface';
export { SHOW_REPOSITORY } from '../domain/repositories/show.repository.interface';
// Repository interfaces (type-only)
export type {
  IMediaRepository,
  MediaUpsertOptions,
} from '../domain/repositories/media.repository.interface';
export type { IMovieRepository } from '../domain/repositories/movie.repository.interface';
export type { IShowRepository } from '../domain/repositories/show.repository.interface';
// Domain types consumed by external modules
export type {
  MediaScoreDataWithTmdbId,
  SnapshotCandidate,
} from '../domain/repositories/media.repository.interface';

// Domain utilities
export {
  effectiveMovieRelease,
  effectiveMovieReleaseDate,
  findReleaseCountry,
  isMovieReleasingFrom,
  resolveMovieRelease,
  type MovieReleaseDates,
  type MovieReleaseEntry,
} from '../domain/utils/movie-release.utils';
export { computeReleaseStatus } from '../domain/utils/release-status.utils';
export {
  MovieReleaseDateKind,
  type MovieReleaseDateKindType,
} from '../domain/constants/movie-release.constants';
export { generateSlug } from '@/common/utils/slug.util';

export { COOLDOWN_REDIS_CLIENT } from '../infrastructure/adapters/redis-cooldown-gate.adapter';

export {
  STUCK_IMPORTS_SWEEP,
  type IStuckImportsSweep,
} from '../domain/ports/stuck-imports-sweep.port';
export {
  RECOVER_STUCK_IMPORTS_DESCRIPTION,
  RECOVER_STUCK_IMPORTS_INTERVAL_MS,
  RECOVER_STUCK_IMPORTS_SCHEDULER_ID,
} from '../domain/constants/stuck-imports.constants';
