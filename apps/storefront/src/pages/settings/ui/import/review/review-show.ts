import type { ImportReviewShow } from '@/shared/api';
import { scoreFromPercent } from '@/shared/lib';
import type { RatedShow } from '@/pages/settings/model/import/rated-shows';

export function toRatedShow(show: ImportReviewShow): RatedShow {
  return {
    mediaItemId: show.mediaItemId,
    title: show.title,
    slug: show.slug,
    year: show.year ?? undefined,
    imageUrl: show.poster?.medium,
    score: scoreFromPercent(show.rating),
  };
}
