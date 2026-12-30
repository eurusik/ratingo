'use client';

import { useAuth } from '@ratingo/web-core/auth';
import { TRAILER_FIELD, publishedValueOf, usePublishedValues } from '@/entities/fix';
import { useTitleTrailers } from '../model/fix-trailers/use-title-trailers';
import { toTrailer, type Trailer } from '../model/trailers';
import { TrailersSection } from './trailers-section';

interface PageTrailersProps {
  mediaItemId: string;
  pageTrailers: Trailer[];
}

export function PageTrailers({ mediaItemId, pageTrailers }: PageTrailersProps) {
  const { canModerate } = useAuth();
  const wasChangedHere =
    publishedValueOf(usePublishedValues(), { mediaItemId }, TRAILER_FIELD) !== undefined;
  const { data } = useTitleTrailers(mediaItemId, canModerate && wasChangedHere);
  const trailers = wasChangedHere && data ? data.shown.map(toTrailer) : pageTrailers;

  return trailers.length > 0 ? <TrailersSection trailers={trailers} /> : null;
}
