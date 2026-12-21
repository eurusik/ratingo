'use client';

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { refreshMediaReviews, reviewRepliesKey } from '@/entities/review';
import { reviewsApi } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { showUndoToast, track } from '@/shared/lib';
import { repliesBeingDeleted } from '../review-visibility';

export function useDeleteReply(mediaItemId: string, reviewId: string): (replyId: string) => void {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const { deleted, deleteFailed } = dict.reviews.replies;
  const { undo } = dict.reviews.toast;

  return useCallback(
    (replyId) => {
      const deleteForGood = async () => {
        try {
          await reviewsApi.deleteReply(replyId);
          track('review_interaction', { action: 'delete' });
          refreshMediaReviews(queryClient, mediaItemId);
          await queryClient.invalidateQueries({ queryKey: reviewRepliesKey(reviewId) });
        } catch (error) {
          console.error('Deleting a reply failed', { replyId, error });
          toast.danger(deleteFailed);
        } finally {
          repliesBeingDeleted.remove(replyId);
        }
      };
      repliesBeingDeleted.add(replyId);
      showUndoToast({
        key: `reply-delete:${replyId}`,
        message: deleted,
        undoLabel: undo,
        onUndo: () => repliesBeingDeleted.remove(replyId),
        onKept: () => void deleteForGood(),
      });
    },
    [queryClient, mediaItemId, reviewId, deleted, undo, deleteFailed],
  );
}
