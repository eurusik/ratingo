'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import { CALENDAR_QUERY_KEY } from '@/entities/episode';
import { useLibraryListsStore, useMediaStateStore } from '@/entities/library';
import { useAskAboutReplies } from '@/entities/push-device';
import { refreshMediaReviewsAndWait } from '@/entities/review';
import { refreshCommunity } from '@/features/community-rating';
import { reviewsApi, type Review, type ReviewDraft } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';
import type { ReviewedMedia } from './reviewed-media';

type PublishFailure = 'exists' | 'failed';

export class ReviewPublishError extends Error {
  constructor(readonly failure: PublishFailure) {
    super(`Review was not published: ${failure}`);
  }
}

async function publishFailureOf(error: unknown): Promise<PublishFailure> {
  return (await getApiErrorCode(error)) === ErrorCode.REVIEW_ALREADY_EXISTS ? 'exists' : 'failed';
}

interface Publication {
  draft: ReviewDraft;
  editing: Review | null;
  onSaved: () => void;
}

export function usePublishReview(media: ReviewedMedia) {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const askAboutReplies = useAskAboutReplies();
  const mediaState = useMediaStateStore();
  const lists = useLibraryListsStore();

  return useMutation<unknown, ReviewPublishError, Publication>({
    mutationFn: async ({ draft, editing }) => {
      try {
        return editing
          ? await reviewsApi.update(editing.id, draft)
          : await reviewsApi.create(media.mediaItemId, media.type, draft);
      } catch (error) {
        console.error('Publishing a review failed', { mediaItemId: media.mediaItemId, error });
        throw new ReviewPublishError(await publishFailureOf(error));
      }
    },
    onSuccess: async (_review, { draft, editing, onSaved }) => {
      onSaved();
      track('review_publish', {
        is_edit: Boolean(editing),
        has_spoiler: draft.hasSpoiler,
        has_text: draft.content.trim().length > 0,
        rating: draft.rating ?? null,
        media_type: media.type,
      });
      mediaState.refresh(media.mediaItemId);
      void lists.refresh();
      void queryClient.invalidateQueries({ queryKey: CALENDAR_QUERY_KEY });
      refreshCommunity(queryClient, media.mediaItemId);
      await refreshMediaReviewsAndWait(queryClient, media.mediaItemId);
      const { saved, published } = dict.reviews.toast;
      if (!editing && askAboutReplies(published)) return;
      toast.success(editing ? saved : published);
    },
  });
}
