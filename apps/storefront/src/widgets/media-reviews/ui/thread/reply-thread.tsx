'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import { ThreadMuteButton } from '@/features/mute-thread';
import type { Review } from '@/shared/api';
import { useSignedInAction } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { replyIntent } from '@/widgets/media-reviews/model/thread/reply-intent';
import type { ReplyTarget } from '@/widgets/media-reviews/model/thread/reply-thread';
import {
  INITIAL_REPLIES_SHOWN,
  MORE_REPLIES_STEP,
  planThread,
} from '@/widgets/media-reviews/model/thread/thread-plan';
import { useDeleteReply } from '@/widgets/media-reviews/model/thread/use-delete-reply';
import { useMissingReplyNotice } from '@/widgets/media-reviews/model/thread/use-missing-reply-notice';
import { useReplies } from '@/widgets/media-reviews/model/thread/use-replies';
import type { Thread } from '@/widgets/media-reviews/model/thread/use-thread';
import { useReviewsActions } from '../reviews-context';
import { MoreRepliesButton } from './more-replies-button';
import { RepliesSkeleton } from './replies-skeleton';
import { ReplyBranchItem } from './reply-branch';
import { UnsentReplyItem } from './unsent-reply-item';

interface ReplyThreadProps {
  review: Review;
  thread: Thread;
  inlineComposer?: ReactNode;
}

export function ReplyThread({ review, thread, inlineComposer = null }: ReplyThreadProps) {
  const { dict } = useTranslation();
  const copy = dict.reviews.replies;
  const { media, viewerId } = useReviewsActions();
  const runSignedIn = useSignedInAction();
  const { query, branches } = useReplies(review.id);
  const deleteReply = useDeleteReply(media.mediaItemId, review.id);
  const [budget, setBudget] = useState(INITIAL_REPLIES_SHOWN);
  const [openBranches, setOpenBranches] = useState<ReadonlySet<string>>(new Set());
  const { target, pick, spotlight, outbox } = thread;
  const { unsent } = outbox;
  useMissingReplyNotice(query, spotlight);

  const spotlightBranch = spotlight
    ? branches.find(({ reply, answers }) =>
        [reply, ...answers].some(({ id }) => id === spotlight.replyId),
      )?.reply.id
    : undefined;
  if (spotlightBranch && !openBranches.has(spotlightBranch)) {
    setOpenBranches(new Set(openBranches).add(spotlightBranch));
  }

  const plan = useMemo(() => {
    const waitingBranches = unsent.flatMap(({ draft }) => draft.parentReplyId ?? []);
    const pinned = new Set([...openBranches, ...waitingBranches]);
    return planThread(branches, { budget, openBranches, pinned });
  }, [branches, budget, openBranches, unsent]);

  const openBranch = useCallback(
    (branchId: string) => setOpenBranches((opened) => new Set(opened).add(branchId)),
    [],
  );
  const answer = (next: ReplyTarget) =>
    runSignedIn(() => pick(next), replyIntent(media.mediaItemId, review.id, next.username, next));

  if (query.isPending && review.repliesCount > 0) {
    return <RepliesSkeleton label={dict.common.loading} repliesCount={review.repliesCount} />;
  }
  if (query.isError && !query.data) {
    return (
      <div role="alert" className="flex items-center gap-3 text-sm text-muted">
        <span className="flex-1">{copy.loadError}</span>
        <Button
          variant="ghost"
          size="sm"
          onPress={() => void query.refetch()}
          className="min-h-tap"
        >
          {dict.common.retry}
        </Button>
      </div>
    );
  }

  const branchIds = new Set(plan.branches.map(({ reply }) => reply.id));
  const unsentOutsideBranches = unsent.filter(
    ({ draft }) => !draft.parentReplyId || !branchIds.has(draft.parentReplyId),
  );
  if (branches.length === 0 && unsent.length === 0) {
    return <p className="text-sm text-muted">{copy.empty}</p>;
  }

  const takesPart =
    viewerId !== null &&
    (review.author.id === viewerId ||
      (query.data ?? []).some(({ author }) => author?.id === viewerId));

  return (
    <div className="flex flex-col gap-4">
      <ul aria-label={copy.list} className="flex flex-col gap-5.5">
        {plan.branches.map((branch) => (
          <ReplyBranchItem
            key={branch.reply.id}
            branch={branch}
            unsent={unsent.filter(({ draft }) => draft.parentReplyId === branch.reply.id)}
            outbox={outbox}
            target={target}
            spotlight={spotlight}
            isOnlyBranch={branches.length === 1}
            inlineComposer={inlineComposer}
            onTarget={answer}
            onOpenBranch={openBranch}
            onDelete={deleteReply}
          />
        ))}
        {unsentOutsideBranches.map((reply) => (
          <li key={reply.id}>
            <UnsentReplyItem reply={reply} outbox={outbox} />
          </li>
        ))}
      </ul>
      {plan.hidden.length > 0 ? (
        <MoreRepliesButton
          hidden={plan.hidden}
          onPress={() => setBudget((shown) => shown + MORE_REPLIES_STEP)}
        />
      ) : null}
      {takesPart ? (
        <ThreadMuteButton
          thread={{ reviewId: review.id, mediaItemId: media.mediaItemId }}
          isMuted={review.threadMuted}
        />
      ) : null}
      <span role="status" className="sr-only">
        {spotlight?.isJustSent ? copy.sent : ''}
      </span>
    </div>
  );
}
