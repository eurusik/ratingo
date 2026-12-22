'use client';

import { useState } from 'react';
import type { Review, ReviewDraft } from '@/shared/api';
import { readStoredDraft, storeDraft } from '../lib/stored-draft';

export interface DraftGaps {
  isRatingMissing: boolean;
  isTextMissing: boolean;
}

interface DraftFields {
  content: string;
  pickedRating: number | null;
  hasSpoiler: boolean;
}

export interface ReviewDraftState {
  content: string;
  rating: number | null;
  hasSpoiler: boolean;
  hasContentChanges: boolean;
  gaps: DraftGaps;
  setContent: (content: string) => void;
  setRating: (rating: number) => void;
  setHasSpoiler: (hasSpoiler: boolean) => void;
  resetContent: () => void;
  forget: () => void;
  toDraft: () => ReviewDraft | null;
}

interface DraftOwner {
  viewerId: string | null;
  mediaItemId: string;
}

export function useReviewDraft(
  editing: Review | null,
  ownRating: number | null,
  { viewerId, mediaItemId }: DraftOwner,
): ReviewDraftState {
  const storageKey = `review:${[viewerId, mediaItemId, editing?.id ?? 'new'].join(':')}`;
  const initialContent = editing?.content ?? '';
  const initialSpoiler = editing?.hasSpoiler ?? false;
  const [fields, setFields] = useState<DraftFields>(() => ({
    content: initialContent,
    pickedRating: null,
    hasSpoiler: initialSpoiler,
    ...readStoredDraft<DraftFields>(storageKey),
  }));
  const { content, pickedRating, hasSpoiler } = fields;
  const rating = pickedRating ?? ownRating ?? editing?.rating ?? null;
  const text = content.trim();
  const gaps: DraftGaps = { isRatingMissing: rating === null, isTextMissing: text === '' };

  const differsFromStart = (next: DraftFields) =>
    next.content.trim() !== initialContent.trim() || next.hasSpoiler !== initialSpoiler;

  const change = (changed: Partial<DraftFields>) => {
    const next = { ...fields, ...changed };
    setFields(next);
    storeDraft(storageKey, differsFromStart(next) ? next : null);
  };

  return {
    content,
    rating,
    hasSpoiler,
    hasContentChanges: differsFromStart(fields),
    gaps,
    setContent: (nextContent) => change({ content: nextContent }),
    setRating: (nextRating) => change({ pickedRating: nextRating }),
    setHasSpoiler: (nextSpoiler) => change({ hasSpoiler: nextSpoiler }),
    resetContent: () => {
      setFields({ ...fields, content: initialContent, hasSpoiler: initialSpoiler });
      storeDraft(storageKey, null);
    },
    forget: () => storeDraft(storageKey, null),
    toDraft: () =>
      rating === null || gaps.isTextMissing ? null : { content: text, rating, hasSpoiler },
  };
}
