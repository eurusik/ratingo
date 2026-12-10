'use client';

import { useState } from 'react';
import { Button } from '@heroui/react';
import { useIsClamped } from '@/shared/lib';

const CHARS_THAT_USUALLY_OVERFLOW_CLAMP = 180;

interface ClampedTextProps {
  id: string;
  text: string;
  lang?: string;
  moreLabel: string;
  lessLabel: string;
}

export function ClampedText({ id, text, lang, moreLabel, lessLabel }: ClampedTextProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { ref, isClamped } = useIsClamped<HTMLParagraphElement>(
    isExpanded,
    text.length >= CHARS_THAT_USUALLY_OVERFLOW_CLAMP,
  );

  return (
    <>
      <p
        ref={ref}
        id={id}
        lang={lang}
        className={`text-[15px] leading-relaxed text-foreground/85 md:text-base ${isExpanded ? '' : 'line-clamp-4 md:line-clamp-none'}`}
      >
        {text}
      </p>
      {isClamped || isExpanded ? (
        <Button
          variant="ghost"
          aria-expanded={isExpanded}
          aria-controls={id}
          onPress={() => setIsExpanded((expanded) => !expanded)}
          className="-my-2 -ms-3 min-h-11 self-start px-3 text-[15px] font-semibold text-accent md:hidden"
        >
          {isExpanded ? lessLabel : moreLabel}
        </Button>
      ) : null}
    </>
  );
}
