import type { DetailFixField } from '@/shared/api';
import type { MediaDetailsView } from '../details-view';

export type PageFacts = Partial<Record<DetailFixField, string | null>>;

const ISO_DAY_LENGTH = 10;

const dayOf = (date: string | undefined) => date?.slice(0, ISO_DAY_LENGTH) ?? null;

export function toPageFacts(view: MediaDetailsView): PageFacts {
  const facts: PageFacts = {
    'media.releaseDate': view.isReleaseYearOnly
      ? (view.year?.toString() ?? null)
      : dayOf(view.releaseDate),
    'media.ageRating': view.ageRating ?? null,
  };
  if (view.type === 'show') return facts;
  return {
    ...facts,
    'media.theatricalReleaseDate': dayOf(view.theatricalReleaseDate),
    'media.digitalReleaseDate': dayOf(view.digitalReleaseDate),
    'media.runtime': view.runtimeMinutes?.toString() ?? null,
  };
}
