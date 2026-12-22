'use client';

import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { Trash2 } from 'lucide-react';
import type { ReviewReply } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { isLiveReply, type ReplyTarget } from '@/widgets/media-reviews/model/thread/reply-thread';
import type { PlannedBranch } from '@/widgets/media-reviews/model/thread/thread-plan';
import type {
  ReplyOutbox,
  UnsentReply,
} from '@/widgets/media-reviews/model/thread/use-reply-outbox';
import type { Spotlight } from '@/widgets/media-reviews/model/thread/use-thread';
import { ReplyItem } from './reply-item';
import { UnsentReplyItem } from './unsent-reply-item';

const BRANCH =
  'relative flex flex-col gap-5.5 [--branch-line:var(--border-tertiary)] data-[active=true]:[--branch-line:var(--accent)]';
const LIT_ON_HOVER = 'hover:[--branch-line:var(--accent)]';
const ROOT_LINE =
  "relative before:absolute before:start-[17px] before:top-10 before:bottom-0 before:w-0.5 before:rounded-full before:bg-(--branch-line) before:transition-colors before:delay-120 before:duration-150 before:content-['']";
const ANSWER = [
  "relative before:absolute before:-start-[25px] before:-top-5.5 before:h-9 before:w-[21px] before:rounded-es-xl before:border-s-2 before:border-b-2 before:border-(--branch-line) before:content-['']",
  'before:transition-colors before:delay-120 before:duration-150',
  "not-last:after:absolute not-last:after:-start-[25px] not-last:after:-top-5.5 not-last:after:-bottom-5.5 not-last:after:w-0.5 not-last:after:bg-(--branch-line) not-last:after:content-['']",
  'after:transition-colors after:delay-120 after:duration-150',
].join(' ');

function DeletedReply() {
  const { dict } = useTranslation();
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-default text-muted"
      >
        <Trash2 className="size-4" />
      </span>
      <p className="text-sm text-muted italic">{dict.reviews.replies.deleted}</p>
    </div>
  );
}

interface ReplyBranchProps {
  branch: PlannedBranch;
  unsent: readonly UnsentReply[];
  outbox: ReplyOutbox;
  target: ReplyTarget | null;
  spotlight: Spotlight | null;
  isOnlyBranch: boolean;
  inlineComposer: ReactNode;
  onTarget: (target: ReplyTarget) => void;
  onOpenBranch: (branchId: string) => void;
  onDelete: (replyId: string) => void;
}

export function ReplyBranchItem({
  branch,
  unsent,
  outbox,
  target,
  spotlight,
  isOnlyBranch,
  inlineComposer,
  onTarget,
  onOpenBranch,
  onDelete,
}: ReplyBranchProps) {
  const { dict } = useTranslation();
  const { reply: root, answers, hiddenAnswers } = branch;
  const isOpenForReplies = isLiveReply(root);
  const hasAnswers = answers.length > 0 || unsent.length > 0;

  const renderReply = (reply: ReviewReply, isAnswer: boolean) => {
    if (!isLiveReply(reply)) return <DeletedReply />;
    const { username } = reply.author;
    return (
      <ReplyItem
        reply={reply}
        isAnswer={isAnswer}
        isAnswered={target?.replyId === reply.id}
        spotlight={spotlight?.replyId === reply.id ? spotlight : null}
        onReply={
          isOpenForReplies
            ? () => onTarget({ replyId: reply.id, branchId: root.id, username })
            : undefined
        }
        onDelete={onDelete}
      >
        {target?.replyId === reply.id ? inlineComposer : null}
      </ReplyItem>
    );
  };

  return (
    <li
      data-active={target?.branchId === root.id}
      className={cn(BRANCH, !isOnlyBranch && LIT_ON_HOVER)}
    >
      <div className={hasAnswers ? ROOT_LINE : undefined}>{renderReply(root, false)}</div>
      {hasAnswers ? (
        <ul
          aria-label={interpolate(dict.reviews.replies.branch, {
            name: root.author?.username ?? dict.reviews.replies.deleted,
          })}
          className="flex flex-col gap-5.5 ps-10.5"
        >
          {answers.map((answer) => (
            <li key={answer.id} className={ANSWER}>
              {renderReply(answer, true)}
            </li>
          ))}
          {hiddenAnswers > 0 ? (
            <li className={ANSWER}>
              <Button
                variant="ghost"
                size="sm"
                onPress={() => onOpenBranch(root.id)}
                className="-my-2 min-h-tap rounded-full px-2.5 text-[13px] font-semibold text-accent"
              >
                {interpolate(dict.reviews.replies.moreInBranch, { count: hiddenAnswers })}
              </Button>
            </li>
          ) : null}
          {unsent.map((reply) => (
            <li key={reply.id} className={ANSWER}>
              <UnsentReplyItem reply={reply} outbox={outbox} />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
