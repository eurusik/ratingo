'use client';

import { useTranslation } from '@/shared/i18n';
import { showUndoToast } from '@/shared/lib';
import type { FixPlace, PublishedFix } from './fix-target';
import { useUndoPublished } from './use-undo-published';

const UNDO_TIMEOUT_MS = 8000;

export function useUndoToast(place: FixPlace) {
  const { dict } = useTranslation();
  const undo = useUndoPublished(place);
  const { first, published: onSite, revert: undoLabel } = dict.fixText;

  return (published: readonly PublishedFix[], isFirstEver: boolean, message = onSite) => {
    if (published.length === 0) return;
    showUndoToast({
      key: `fix:${place.mediaItemId}`,
      ...(isFirstEver ? { message: first.title, description: first.text } : { message }),
      undoLabel,
      timeout: UNDO_TIMEOUT_MS,
      onUndo: () => undo.mutate(published),
    });
  };
}
