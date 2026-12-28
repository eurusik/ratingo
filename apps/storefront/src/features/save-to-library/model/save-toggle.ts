'use client';

import { useAuth } from '@ratingo/web-core/auth';
import { isSaved, useSaveStatus, useWatchStatus, type WatchStatus } from '@/entities/library';
import { useSignedInAction } from '@/shared/auth';
import type { MediaType } from '@/shared/api';
import type { HomeBlock } from '@/shared/lib';
import { useLibrarySave } from './library-save';
import type { SavableMedia } from './saved-lists';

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

export type SaveButtonLook = 'unsaved' | 'saved' | 'watching' | 'watched' | 'again';

const LOOKS: Record<WatchStatus, Record<'saved' | 'unsaved', SaveButtonLook>> = {
  none: { saved: 'saved', unsaved: 'unsaved' },
  watching: { saved: 'watching', unsaved: 'watching' },
  watched: { saved: 'again', unsaved: 'watched' },
};

const TOGGLE_LOOKS: ReadonlySet<SaveButtonLook> = new Set(['unsaved', 'saved']);
const SELECTED_LOOKS: ReadonlySet<SaveButtonLook> = new Set(['saved', 'again']);

export function useSaveButton(
  media: Omit<SavableMedia, 'origin'> & { type: MediaType },
  origin?: HomeBlock,
) {
  const { saved, toggle } = useSaveToggle(media, origin);
  const look = LOOKS[useWatchStatus(media)][saved ? 'saved' : 'unsaved'];

  return {
    look,
    saved,
    toggle,
    isSelected: SELECTED_LOOKS.has(look),
    opensMenuOnTap: !TOGGLE_LOOKS.has(look),
  };
}
