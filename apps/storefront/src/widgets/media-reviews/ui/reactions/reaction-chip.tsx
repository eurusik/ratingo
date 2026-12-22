'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { REACTION_EMOJI } from '@/entities/review';
import type { Reaction } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';
import { attachLongPress } from '@/shared/ui';

export type ReactionSize = 'md' | 'sm';

export const CHIP_BUTTON =
  'group/chip inline-flex min-h-tap min-w-tap touch-manipulation items-center justify-center px-0.5 outline-none select-none [-webkit-touch-callout:none]';
export const CHIP_PILL =
  'inline-flex items-center justify-center rounded-full bg-default font-semibold text-foreground/85 transition-[background-color,transform] duration-150 group-hover/chip:bg-default-hover group-focus-visible/chip:outline-2 group-focus-visible/chip:outline-offset-2 group-focus-visible/chip:outline-focus group-active/chip:scale-96';
export const CHIP_SIZE: Record<ReactionSize, string> = {
  md: 'h-9 gap-1 px-2.5 text-[15px] md:gap-1.5 md:px-3',
  sm: 'h-7 gap-1 px-2.5 text-[13px]',
};
const EMOJI_SIZE: Record<ReactionSize, string> = { md: 'text-lg', sm: 'text-sm' };
const CHOSEN_PILL =
  'bg-accent-soft text-accent-soft-foreground inset-ring inset-ring-accent/60 group-hover/chip:bg-accent-soft-hover';

interface ReactionChipProps {
  reaction: Reaction;
  count: number;
  isMine: boolean;
  isOwnContent: boolean;
  size: ReactionSize;
  onToggle: (reaction: Reaction, isOn: boolean) => void;
  onShowReactors: (reaction: Reaction) => void;
}

export function ReactionChip({
  reaction,
  count,
  isMine,
  isOwnContent,
  size,
  onToggle,
  onShowReactors,
}: ReactionChipProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.reviews.reactions;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [taps, setTaps] = useState(0);
  const label = interpolate(isOwnContent ? copy.chipWho : copy.chip, {
    name: dict.reactionNames[reaction],
    count,
  });

  useEffect(() => {
    if (!buttonRef.current) return;
    return attachLongPress(buttonRef.current, () => onShowReactors(reaction));
  }, [onShowReactors, reaction]);

  const press = () => {
    if (isOwnContent) {
      onShowReactors(reaction);
      return;
    }
    setTaps((previous) => previous + 1);
    onToggle(reaction, !isMine);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-pressed={isOwnContent ? undefined : isMine}
      aria-haspopup={isOwnContent ? 'dialog' : undefined}
      onClick={press}
      className={CHIP_BUTTON}
    >
      <span className={cn(CHIP_PILL, CHIP_SIZE[size], isMine && CHOSEN_PILL)}>
        <span
          key={taps}
          aria-hidden
          className={cn(
            'leading-none',
            EMOJI_SIZE[size],
            taps > 0 && 'motion-safe:animate-reaction-bump',
          )}
        >
          {REACTION_EMOJI[reaction]}
        </span>
        <span className="tabular-nums">{formatCompactCount(locale, count)}</span>
      </span>
    </button>
  );
}
