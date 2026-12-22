'use client';

import { createContext, useContext } from 'react';
import type { Review } from '@/shared/api';
import type { ViewerProgress } from '../model/progress/progress';
import type { ReplyDrafts } from '../model/thread/reply-drafts';
import type { ThreadFocus } from '../model/thread/thread-focus';
import type { ReviewedMedia } from '../model/reviewed-media';

export interface ReviewsActions {
  media: ReviewedMedia;
  viewerId: string | null;
  ownRating: number | null;
  viewerProgress: ViewerProgress;
  isDesktop: boolean;
  replyDrafts: ReplyDrafts;
  threadFocus: ThreadFocus | null;
  forgetThreadFocus: () => void;
  compose: (editing?: Review) => void;
  report: (review: Review) => void;
  prepareThread: (review: Review) => void;
  openThread: (review: Review) => void;
  remove: (review: Review) => void;
}

const ReviewsContext = createContext<ReviewsActions | null>(null);

export const ReviewsProvider = ReviewsContext.Provider;

export function useReviewsActions(): ReviewsActions {
  const actions = useContext(ReviewsContext);
  if (!actions) throw new Error('useReviewsActions must be used inside ReviewsProvider');
  return actions;
}
