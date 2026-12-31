import { MediaType } from '@/common/enums/media-type.enum';
import { ReleaseStatus } from '@/common/enums/release-status.enum';
import { startOfUtcDay } from '@/common/utils/date.util';
import {
  computeReleaseStatus,
  isMovieReleasingFrom,
  type MovieReleaseDates,
} from '@/modules/catalog/public';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import { isAwaitingPremiere, premiereFactsOf } from '@/modules/shared/show-premiere';

function movieReleaseDates(media: NormalizedMedia): MovieReleaseDates {
  return {
    releaseDate: media.releaseDate,
    theatricalReleaseDate: media.details?.theatricalReleaseDate,
    digitalReleaseDate: media.details?.digitalReleaseDate,
  };
}

export function isShowAwaitingPremiere(media: NormalizedMedia, now: Date): boolean {
  return isAwaitingPremiere(premiereFactsOf(media, now), now);
}

export function isUnreleasedMovie(media: NormalizedMedia, now: Date): boolean {
  return computeReleaseStatus(movieReleaseDates(media), now) === ReleaseStatus.UPCOMING;
}

export function isAwaitingRelease(media: NormalizedMedia, type: MediaType, now: Date): boolean {
  if (type === MediaType.SHOW) return isShowAwaitingPremiere(media, now);
  return isMovieReleasingFrom(movieReleaseDates(media), startOfUtcDay(now));
}
