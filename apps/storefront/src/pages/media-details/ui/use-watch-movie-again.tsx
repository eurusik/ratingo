'use client';

import type { MouseEvent } from 'react';
import { useMediaState } from '@/entities/library';
import { useWatchAgain } from '@/features/save-to-library';
import { mediaRoute } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { closeUndoToast } from '@/shared/lib';
import { ForwardLink } from '@/shared/ui';
import type { ActionMedia } from '../model/action-media';
import { openRating } from '../model/rating-request';

type WatchedMedia = Pick<ActionMedia, 'mediaItemId' | 'type' | 'slug' | 'title'>;

export function useWatchMovieAgain(media: WatchedMedia): () => void {
  const { dict } = useTranslation();
  const watchAgain = useWatchAgain();
  const { mediaState } = useMediaState(media.mediaItemId);
  const { mediaItemId, title, type, slug } = media;
  const { rate, changeRating } = dict.saveToLibrary.toast;

  const openRatingHere = (event: MouseEvent) => {
    if (!openRating(mediaItemId)) return;
    event.preventDefault();
    closeUndoToast(mediaItemId);
  };

  return () =>
    watchAgain(
      { mediaItemId, title },
      <ForwardLink
        href={mediaRoute(type, slug)}
        onClick={openRatingHere}
        className="text-sm font-semibold text-accent no-underline"
      >
        {mediaState?.rating == null ? rate : changeRating}
      </ForwardLink>,
    );
}
