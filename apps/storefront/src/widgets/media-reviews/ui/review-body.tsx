'use client';

import { useEffect, useId, useState } from 'react';
import { Button } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { useIsClamped } from '@/shared/lib';
import { SpoilerCover } from '@/shared/ui';

const CHARS_THAT_USUALLY_OVERFLOW_CLAMP = 160;
const EXTRA_BLANK_LINES = /\n\s*\n(\s*\n)+/g;
const CLAMP = { review: 'line-clamp-6', reply: 'line-clamp-4' } as const;

interface ClampedTextProps {
  text: string;
  mention: string | null;
  takesFocus: boolean;
  clamp: string;
}

function ClampedText({ text, mention, takesFocus, clamp }: ClampedTextProps) {
  const { dict } = useTranslation();
  const textId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const { ref, isClamped } = useIsClamped<HTMLParagraphElement>(
    isExpanded,
    text.length >= CHARS_THAT_USUALLY_OVERFLOW_CLAMP,
  );

  useEffect(() => {
    if (takesFocus) ref.current?.focus({ preventScroll: true });
  }, [takesFocus, ref]);

  return (
    <>
      <p
        ref={ref}
        id={textId}
        tabIndex={-1}
        className={`text-[15px] outline-none leading-normal wrap-anywhere whitespace-pre-line text-foreground/90 md:max-w-[72ch] ${isExpanded ? '' : clamp}`}
      >
        {mention ? <span className="text-accent">@{mention} </span> : null}
        {text}
      </p>
      {isClamped && !isExpanded ? (
        <Button
          variant="ghost"
          aria-expanded={false}
          aria-controls={textId}
          onPress={() => {
            setIsExpanded(true);
            ref.current?.focus({ preventScroll: true });
          }}
          className="-my-2 -ms-3 min-h-tap self-start px-3 text-sm font-semibold text-accent"
        >
          {dict.reviews.card.readMore}
        </Button>
      ) : null}
    </>
  );
}

interface ReviewBodyProps {
  text: string;
  coverLabel: string | null;
  mention?: string | null;
  lines?: keyof typeof CLAMP;
}

export function ReviewBody({
  text,
  coverLabel,
  mention = null,
  lines = 'review',
}: ReviewBodyProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const tidyText = text.replace(EXTRA_BLANK_LINES, '\n\n');
  if (coverLabel && !isRevealed) {
    return (
      <SpoilerCover text={tidyText} revealLabel={coverLabel} onReveal={() => setIsRevealed(true)} />
    );
  }
  return (
    <ClampedText text={tidyText} mention={mention} takesFocus={isRevealed} clamp={CLAMP[lines]} />
  );
}
