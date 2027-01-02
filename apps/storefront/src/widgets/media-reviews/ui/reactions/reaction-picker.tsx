'use client';

import { useState } from 'react';
import { Button, Popover } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { SmilePlus } from 'lucide-react';
import { REACTIONS, REACTION_EMOJI } from '@/entities/review';
import type { Reaction } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface ReactionPickerProps {
  mine: readonly Reaction[];
  onToggle: (reaction: Reaction, isOn: boolean) => void;
  className?: string;
}

export function ReactionPicker({ mine, onToggle, className }: ReactionPickerProps) {
  const { dict } = useTranslation();
  const copy = dict.reviews.reactions;
  const [isOpen, setIsOpen] = useState(false);

  const pick = (reaction: Reaction) => {
    setIsOpen(false);
    onToggle(reaction, !mine.includes(reaction));
  };

  return (
    <Popover isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button
        isIconOnly
        variant="ghost"
        aria-label={copy.add}
        className={cn('size-11 rounded-full text-muted', className)}
      >
        <SmilePlus aria-hidden className="size-5" />
      </Button>
      <Popover.Content placement="top start" offset={4} className="rounded-full p-1">
        <Popover.Dialog aria-label={copy.group} className="flex gap-0.5 p-0">
          {REACTIONS.map((reaction) => {
            const isMine = mine.includes(reaction);
            return (
              <button
                key={reaction}
                type="button"
                aria-label={dict.reactionNames[reaction]}
                aria-pressed={isMine}
                onClick={() => pick(reaction)}
                className={cn(
                  'flex size-11 touch-manipulation items-center justify-center rounded-full text-2xl leading-none outline-none transition-transform duration-150 hover:scale-115 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus motion-reduce:transition-none',
                  isMine && 'bg-accent-soft',
                )}
              >
                {REACTION_EMOJI[reaction]}
              </button>
            );
          })}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}
