'use client';

import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { rollDiff, rollingDigitCount, type RollDirection, type RollPart } from './roll-diff';
import { useRolledValue, type Rolled } from './use-rolled-value';

const DIGIT_STAGGER_MS = 45;
const DIGIT_IN_DELAY_MS = 60;
const DIGIT_SETTLE_MS = 440;
const LINE_IN_DELAY_MS = 60;
const LINE_SETTLE_MS = 380;

const STACKED = '[grid-area:1/1]';

const LINE_OUT: Record<RollDirection, string> = {
  up: 'motion-safe:animate-line-out-up motion-reduce:animate-fade-out',
  down: 'motion-safe:animate-line-out-down motion-reduce:animate-fade-out',
};

const LINE_IN: Record<RollDirection, string> = {
  up: 'motion-safe:animate-line-in-up motion-reduce:animate-fade-in',
  down: 'motion-safe:animate-line-in-down motion-reduce:animate-fade-in',
};

const DIGIT_OUT: Record<RollDirection, string> = {
  up: 'motion-safe:animate-digit-out-up motion-reduce:animate-fade-out',
  down: 'motion-safe:animate-digit-out-down motion-reduce:animate-fade-out',
};

const DIGIT_IN: Record<RollDirection, string> = {
  up: 'motion-safe:animate-digit-in-up motion-reduce:animate-fade-in',
  down: 'motion-safe:animate-digit-in-down motion-reduce:animate-fade-in',
};

const SLOT: Record<'kept' | 'grow' | 'vanish', string> = {
  kept: 'w-[1ch]',
  grow: 'w-[1ch] motion-safe:animate-digit-grow',
  vanish: 'w-[1ch] motion-safe:animate-digit-vanish motion-reduce:w-0',
};

function delayed(ms: number): CSSProperties {
  return { animationDelay: `${ms}ms` };
}

interface LineStackProps {
  rolled: Rolled<ReactNode>;
  direction: RollDirection;
  delayMs: number;
  className?: string;
}

function LineStack({ rolled, direction, delayMs, className }: LineStackProps) {
  return (
    <span className={cn('grid overflow-hidden', className)}>
      <span
        key={`was-${rolled.turn}`}
        aria-hidden
        className={cn(STACKED, LINE_OUT[direction])}
        style={delayed(delayMs)}
      >
        {rolled.previous}
      </span>
      <span
        key={`now-${rolled.turn}`}
        className={cn(STACKED, LINE_IN[direction])}
        style={delayed(delayMs + LINE_IN_DELAY_MS)}
      >
        {rolled.current}
      </span>
    </span>
  );
}

interface RollingLineProps {
  id: string;
  direction: RollDirection;
  delayMs?: number;
  className?: string;
  children: ReactNode;
}

export function RollingLine({ id, direction, delayMs = 0, className, children }: RollingLineProps) {
  const rolled = useRolledValue(children, id, delayMs + LINE_IN_DELAY_MS + LINE_SETTLE_MS);

  if (rolled.previous === undefined) return <span className={className}>{rolled.current}</span>;
  return (
    <LineStack rolled={rolled} direction={direction} delayMs={delayMs} className={className} />
  );
}

function RollingDigit({
  part,
  direction,
}: {
  part: Extract<RollPart, { kind: 'digit' }>;
  direction: RollDirection;
}) {
  const outDelay = part.order * DIGIT_STAGGER_MS;
  return (
    <span
      className={cn('relative inline-block h-[1lh] overflow-hidden align-top', SLOT[part.slot])}
    >
      <span
        aria-hidden
        className={cn('absolute inset-0 flex justify-center', DIGIT_OUT[direction])}
        style={delayed(outDelay)}
      >
        {part.was}
      </span>
      <span
        className={cn('absolute inset-0 flex justify-center', DIGIT_IN[direction])}
        style={delayed(outDelay + DIGIT_IN_DELAY_MS)}
      >
        {part.now}
      </span>
    </span>
  );
}

interface RollingDigitsProps {
  text: string;
  direction: RollDirection;
  className?: string;
}

export function RollingDigits({ text, direction, className }: RollingDigitsProps) {
  const rolled = useRolledValue(text, text, DIGIT_SETTLE_MS + DIGIT_STAGGER_MS * text.length);
  const parts = rolled.previous === undefined ? null : rollDiff(rolled.current, rolled.previous);

  if (rolled.previous === undefined) return <span className={className}>{rolled.current}</span>;
  if (!parts || rollingDigitCount(parts) === 0) {
    return <LineStack rolled={rolled} direction={direction} delayMs={0} className={className} />;
  }
  return (
    <span className={cn('whitespace-pre tabular-nums', className)}>
      {parts.map((part) =>
        part.kind === 'text' ? (
          part.text
        ) : (
          <RollingDigit key={`${rolled.turn}-${part.order}`} part={part} direction={direction} />
        ),
      )}
    </span>
  );
}
