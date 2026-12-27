'use client';

import { useAuth } from '@ratingo/web-core/auth';
import { isSaved, useIsWatchedMovie, useSaveStatus } from '@/entities/library';
import { useSignedInAction } from '@/shared/auth';
import type { MediaType } from '@/shared/api';
import type { HomeBlock } from '@/shared/lib';
import { useLibrarySave, type SavableMedia } from './library-save';

export function useSaveToggle(media: Omit<SavableMedia, 'origin'>, origin?: HomeBlock) {
  const { isAuthenticated } = useAuth();
  const runSignedIn = useSignedInAction();
  const { toggleSaved, save } = useLibrarySave();
  const saved = isSaved(useSaveStatus(media.mediaItemId));
  const savable = { mediaItemId: media.mediaItemId, title: media.title };

  const toggle = () => {
    if (isAuthenticated) toggleSaved({ ...savable, origin });
    else runSignedIn(() => save({ ...savable, origin }), { kind: 'save', ...savable });
  };

  return { saved, toggle };
}

export type SaveButtonLook = 'unsaved' | 'saved' | 'watched';

export function useSaveButton(
  media: Omit<SavableMedia, 'origin'> & { type: MediaType },
  origin?: HomeBlock,
) {
  const { saved, toggle } = useSaveToggle(media, origin);
  const isWatched = useIsWatchedMovie(media);
  const unsavedLook: SaveButtonLook = isWatched ? 'watched' : 'unsaved';
  const look: SaveButtonLook = saved ? 'saved' : unsavedLook;

  return { look, saved, toggle };
}
