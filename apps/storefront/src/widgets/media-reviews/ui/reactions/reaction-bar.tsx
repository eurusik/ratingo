'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { Users } from 'lucide-react';
import { REACTION_EMOJI } from '@/entities/review';
import type { Reaction, ReactionState } from '@/shared/api';
import { useSignedInAction } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import type { ReactionSubject } from '@/widgets/media-reviews/model/reactions/reaction-subject';
import { useToggleReaction } from '@/widgets/media-reviews/model/reactions/use-toggle-reaction';
import { visibleChips } from '@/widgets/media-reviews/model/reactions/visible-chips';
import { useReviewsActions } from '../reviews-context';
import {
  CHIP_BUTTON,
  CHIP_PILL,
  CHIP_SIZE,
  ReactionChip,
  type ReactionSize,
} from './reaction-chip';
import { ReactionPicker } from './reaction-picker';
import { ReactorsDialog } from './reactors-dialog';
import type { ReactorsTab } from './reactors-tab';

interface ReactionBarProps {
  subject: ReactionSubject;
  state: ReactionState;
  isOwnContent: boolean;
  size: ReactionSize;
  limit: number;
  pickerClassName?: string;
  children?: ReactNode;
}

export function ReactionBar({
  subject,
  state,
  isOwnContent,
  size,
  limit,
  pickerClassName,
  children,
}: ReactionBarProps) {
  const { dict } = useTranslation();
  const { media, isDesktop } = useReviewsActions();
  const runSignedIn = useSignedInAction();
  const { type, id, reviewId } = subject;
  const change = useToggleReaction(media.mediaItemId, subject, state);
  const [openTab, setOpenTab] = useState<ReactorsTab | null>(null);
  const { shown, hiddenCount } = visibleChips(state, limit);
  const copy = dict.reviews.reactions;

  const toggle = (reaction: Reaction, isOn: boolean) =>
    runSignedIn(() => change({ reaction, isOn }), {
      kind: 'react',
      title: REACTION_EMOJI[reaction],
      mediaItemId: media.mediaItemId,
      reviewId,
      replyId: type === 'reply' ? id : null,
      reaction,
    });

  const whoTrigger =
    hiddenCount > 0 ? (
      <Button
        variant="ghost"
        aria-label={copy.allAndWho}
        className={cn(CHIP_BUTTON, 'h-auto bg-transparent hover:bg-transparent')}
      >
        <span className={cn(CHIP_PILL, CHIP_SIZE[size], 'text-muted tabular-nums')}>
          +{hiddenCount}
        </span>
      </Button>
    ) : (
      <Button
        isIconOnly
        variant="ghost"
        aria-label={copy.who}
        className="sr-only size-11 rounded-full text-muted focus-visible:not-sr-only focus-visible:size-11 aria-expanded:opacity-100 md:pointer-fine:not-sr-only md:pointer-fine:size-11 md:pointer-fine:opacity-0 md:pointer-fine:transition-opacity md:pointer-fine:group-hover/bar:opacity-100 md:pointer-fine:focus-visible:opacity-100"
      >
        <Users aria-hidden className="size-5" />
      </Button>
    );

  const whoDialog = (
    <ReactorsDialog
      trigger={whoTrigger}
      isDesktop={isDesktop}
      subject={subject}
      state={state}
      tab={openTab}
      onTabChange={setOpenTab}
    />
  );

  return (
    <div className="group/bar relative flex flex-wrap items-center">
      {shown.map((reaction) => (
        <ReactionChip
          key={reaction}
          reaction={reaction}
          count={state.reactions[reaction]}
          isMine={state.myReactions.includes(reaction)}
          isOwnContent={isOwnContent}
          size={size}
          onToggle={toggle}
          onShowReactors={setOpenTab}
        />
      ))}
      {hiddenCount > 0 ? whoDialog : null}
      {children}
      {isOwnContent ? null : (
        <ReactionPicker mine={state.myReactions} onToggle={toggle} className={pickerClassName} />
      )}
      {hiddenCount === 0 && shown.length > 0 ? whoDialog : null}
    </div>
  );
}
