'use client';

import { useState } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { RollingDigits, type RollDirection } from '@/shared/ui';
import { useFreshValue } from './use-fresh-value';

const FRESH_COLOR = 'transition-colors duration-700 motion-reduce:transition-none';

interface FreshTextProps {
  text: string;
  className?: string;
}

export function FreshText({ text, className }: FreshTextProps) {
  const { ref, isFresh } = useFreshValue<HTMLSpanElement>(text);
  return (
    <span ref={ref} className={cn(FRESH_COLOR, className, isFresh && 'text-(--header-action)')}>
      {text}
    </span>
  );
}

interface FreshNumberProps extends FreshTextProps {
  value: number;
}

export function FreshNumber({ value, text, className }: FreshNumberProps) {
  const { ref, isFresh } = useFreshValue<HTMLSpanElement>(text);
  const [last, setLast] = useState<{ value: number; direction: RollDirection }>({
    value,
    direction: 'up',
  });
  const direction = value === last.value ? last.direction : value > last.value ? 'up' : 'down';
  if (value !== last.value) setLast({ value, direction });

  return (
    <span
      ref={ref}
      className={cn(
        FRESH_COLOR,
        'whitespace-nowrap',
        className,
        isFresh && 'text-(--header-action)',
      )}
    >
      <RollingDigits text={text} direction={direction} />
    </span>
  );
}
