'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Button } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { AppointFromUserCard } from '@/features/appoint-moderator';
import type { Community } from '@/features/community-rating';
import { useMediaState } from '@/entities/library';
import type { Review } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { EMPTY_STATE_ACTION, EmptyState, SectionError } from '@/shared/ui';
import { useIds } from '../lib/id-set';
import {
  reportedReviews,
  resetReportedReviewsOnViewerChange,
  reviewsBeingDeleted,
} from '../model/review-visibility';
import { useViewerProgress } from '../model/progress/use-viewer-progress';
import type { ReviewedMedia } from '../model/reviewed-media';
import { useComposeState } from '../model/use-compose-state';
import { useDeleteReview } from '../model/use-delete-review';
import { useOrderedReviews } from '../model/use-ordered-reviews';
import { useFocusedReview } from '../model/use-focused-review';
import { useReplayAfterSignIn } from '../model/use-replay-after-sign-in';
import { createReplyDrafts } from '../model/thread/reply-drafts';
import { useEarlyReplies, usePrefetchReplies } from '../model/thread/use-replies';
import { useThreadFocus } from '../model/thread/use-thread-focus';
import { useMyReview } from '../model/use-review-lists';
import { CommunityAside } from './community-aside';
import { ReportedReview } from './reported-review';
import { ReviewCard } from './review-card';
import { ReviewDialogs } from './review-dialogs';
import { ReviewsProvider, useReviewsActions, type ReviewsActions } from './reviews-context';
import { REVIEWS_HEADING_ID, focusReviewsHeading } from './reviews-heading';
import { InlineComposeSkeleton, ReviewsSkeleton } from './reviews-skeleton';
import { preloadThread, usePreloadedThread } from './thread/preloaded-threads';
import { EmptyReviews, GuestPrompt, ResolvingViewerPrompt, WritePrompt } from './viewer-prompt';

const InlineCompose = dynamic(
  () => import('./inline-compose').then((module) => module.InlineCompose),
  { ssr: false, loading: InlineComposeSkeleton },
);

type ReviewsStatus = 'pending' | 'error' | 'success';

export interface ReviewsBoardProps {
  media: ReviewedMedia;
  community: Community;
  reviews: readonly Review[];
  total: number;
  status: ReviewsStatus;
  onRetry: () => void;
  heading: ReactNode;
  isPageHeading?: boolean;
  footer?: ReactNode;
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { dict } = useTranslation();
  return <SectionError title={dict.reviews.loadError} onRetry={onRetry} className="min-h-60" />;
}

interface ViewerSlotProps {
  hasMine: boolean;
  isEmpty: boolean;
  editing: Review | null;
  onDoneEditing: () => void;
}

function ViewerSlot({ hasMine, isEmpty, editing, onDoneEditing }: ViewerSlotProps) {
  const { isAuthenticated } = useAuth();
  const { isDesktop } = useReviewsActions();

  if (isDesktop && editing) {
    return <InlineCompose key={editing.id} editing={editing} onDone={onDoneEditing} />;
  }
  if (hasMine) return null;
  if (isDesktop && isAuthenticated) return <InlineCompose editing={null} onDone={onDoneEditing} />;
  if (isEmpty) return <EmptyReviews />;
  return isAuthenticated ? <WritePrompt /> : <GuestPrompt />;
}

export function ReviewsBoard({
  media,
  community,
  reviews,
  total,
  status,
  onRetry,
  heading,
  isPageHeading = false,
  footer,
}: ReviewsBoardProps) {
  const { dict } = useTranslation();
  const { user, isLoading: isAuthResolving } = useAuth();
  const viewerId = user?.id ?? null;
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const ownRating = useMediaState(media.mediaItemId).mediaState?.rating ?? null;
  const myReview = useMyReview(media.mediaItemId, reviews);
  const reported = useIds(reportedReviews);
  const deleting = useIds(reviewsBeingDeleted);
  const deleteReview = useDeleteReview(media.mediaItemId);
  const compose = useComposeState();
  const [reportTarget, setReportTarget] = useState<Review | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [replyDrafts] = useState(createReplyDrafts);
  const {
    focus: threadFocus,
    linkedReviewId: linkedId,
    focusThread,
    forgetFocus: forgetThreadFocus,
  } = useThreadFocus();
  useEarlyReplies(linkedId);
  const prefetchReplies = usePrefetchReplies();
  const [followedFocus, setFollowedFocus] = useState(threadFocus);
  if (threadFocus !== followedFocus) {
    setFollowedFocus(threadFocus);
    setThreadId(threadFocus?.reviewId ?? null);
  }
  const focused = useFocusedReview(
    media.mediaItemId,
    status === 'success' ? linkedId : null,
    myReview.mine?.id === linkedId || reviews.some((review) => review.id === linkedId),
  );
  const others = useMemo(
    () => (focused.review ? [focused.review, ...reviews] : reviews),
    [focused.review, reviews],
  );

  useEffect(() => resetReportedReviewsOnViewerChange(viewerId), [viewerId]);
  useReplayAfterSignIn(media.mediaItemId, myReview, compose.open, focusThread);

  const editingInline = isDesktop && compose.isOpen ? compose.editing : null;
  const { ordered, ownReview, isDeletingMine } = useOrderedReviews({
    mine: myReview.mine,
    others,
    deleting,
    editingInline,
  });
  usePreloadedThread({ isLinked: linkedId !== null, hasReviews: ordered.length > 0, isDesktop });
  const viewerProgress = useViewerProgress(media.mediaItemId, ordered.length > 0);
  const threadReview = ordered.find((review) => review.id === threadId) ?? null;

  const closeThread = useCallback(() => {
    setThreadId(null);
    forgetThreadFocus();
  }, [forgetThreadFocus]);
  const remove = useCallback(
    (review: Review) => {
      deleteReview(review);
      forgetThreadFocus();
      focusReviewsHeading();
    },
    [deleteReview, forgetThreadFocus],
  );
  const showReviews = () => {
    forgetThreadFocus();
    focusReviewsHeading();
  };
  const closeReport = useCallback(() => {
    setReportTarget(null);
    focusReviewsHeading();
  }, []);

  const actions = useMemo<ReviewsActions>(
    () => ({
      media,
      viewerId,
      ownRating,
      viewerProgress,
      isDesktop,
      replyDrafts,
      threadFocus,
      forgetThreadFocus,
      compose: compose.open,
      report: setReportTarget,
      prepareThread: (review) => {
        preloadThread(isDesktop);
        prefetchReplies(review.id);
      },
      openThread: (review) => setThreadId(review.id),
      remove,
    }),
    [
      media,
      viewerId,
      ownRating,
      viewerProgress,
      isDesktop,
      replyDrafts,
      threadFocus,
      forgetThreadFocus,
      compose.open,
      prefetchReplies,
      remove,
    ],
  );

  const isListReady = status === 'success';
  const isViewerResolving = myReview.isResolving || isAuthResolving;
  const showsViewerSlot = isListReady && !isViewerResolving && !isDeletingMine && !myReview.isError;
  const hasLoadError = status === 'error' || myReview.isError || focused.isError;
  const retryFailedLoads = () => {
    if (status === 'error') onRetry();
    if (myReview.isError) myReview.retry();
    if (focused.isError) focused.retry();
  };

  return (
    <AppointFromUserCard>
      <ReviewsProvider value={actions}>
        <section
          aria-labelledby={REVIEWS_HEADING_ID}
          aria-busy={status === 'pending'}
          className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:gap-x-12"
        >
          <div className="flex min-w-0 flex-col gap-4">
            {heading}
            {hasLoadError ? <LoadError onRetry={retryFailedLoads} /> : null}
            {status === 'pending' ? <ReviewsSkeleton /> : null}
            {isListReady && isViewerResolving && !isDeletingMine ? <ResolvingViewerPrompt /> : null}
            {showsViewerSlot ? (
              <ViewerSlot
                hasMine={ownReview !== null}
                isEmpty={total === 0 && ordered.length === 0}
                editing={editingInline}
                onDoneEditing={compose.close}
              />
            ) : null}
            {!isAuthResolving && viewerId === null && ordered.some(({ spoiler }) => spoiler) ? (
              <p className="text-sm text-muted">{dict.reviews.spoiler.guestHint}</p>
            ) : null}
            {focused.isGone && threadFocus ? (
              <div role="status">
                <EmptyState
                  title={dict.reviews.replies.threadGone}
                  text={dict.reviews.replies.threadGoneText}
                  action={
                    <Button
                      variant="secondary"
                      onPress={showReviews}
                      className={EMPTY_STATE_ACTION}
                    >
                      {interpolate(dict.reviews.replies.threadGoneAction, { title: media.title })}
                    </Button>
                  }
                />
              </div>
            ) : null}
            {ordered.map((review) =>
              reported.has(review.id) ? (
                <ReportedReview key={review.id} review={review} />
              ) : (
                <ReviewCard key={review.id} review={review} />
              ),
            )}
            {footer}
          </div>
          <CommunityAside
            title={media}
            fromPage={community}
            headingLevel={isPageHeading ? 'h2' : 'h3'}
          />
        </section>
        <ReviewDialogs
          isPhone={!isDesktop}
          canCompose={viewerId !== null}
          compose={compose}
          threadReview={threadReview}
          onCloseThread={closeThread}
          reportReview={reportTarget}
          onCloseReport={closeReport}
        />
      </ReviewsProvider>
    </AppointFromUserCard>
  );
}
