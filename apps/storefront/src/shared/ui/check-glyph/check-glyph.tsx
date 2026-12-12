import type { AnimationEvent } from 'react';
import { cn } from '@ratingo/web-core/lib';

export type CheckMotion = 'draw' | 'undraw';

export type CheckTone = 'success' | 'accent';

const TONES: Record<
  CheckTone,
  { base: string; ring: string; reducedRing: string; fill: string; tick: string }
> = {
  success: {
    base: 'stroke-muted',
    ring: 'stroke-success',
    reducedRing: 'motion-reduce:stroke-success',
    fill: 'bg-success',
    tick: 'stroke-foreground',
  },
  accent: {
    base: 'stroke-muted/40',
    ring: 'stroke-accent',
    reducedRing: 'motion-reduce:stroke-accent',
    fill: 'bg-accent',
    tick: 'stroke-accent-foreground',
  },
};

const TICK = 'M15.5 22.5l4.5 4.5 9-9.5';
const RING_LENGTH = 126;
const TICK_LENGTH = 24;
const FINAL_KEYFRAMES: Record<CheckMotion, readonly string[]> = {
  draw: ['check-tick', 'fade-in'],
  undraw: ['check-ring-undraw'],
};

interface CheckGlyphProps {
  isOn: boolean;
  tone: CheckTone;
  motion?: CheckMotion;
  idleTickClassName?: string;
  previewRingClassName?: string;
  onMotionEnd?: () => void;
}

function ringMotionClass(isOn: boolean, motion: CheckMotion | undefined): string | undefined {
  if (motion === 'draw' && isOn) return 'motion-safe:animate-check-ring-draw';
  if (motion === 'undraw' && !isOn) return 'motion-safe:animate-check-ring-undraw';
  return undefined;
}

export function CheckGlyph({
  isOn,
  tone,
  motion,
  idleTickClassName,
  previewRingClassName,
  onMotionEnd,
}: CheckGlyphProps) {
  const colors = TONES[tone];
  const isDrawing = motion === 'draw' && isOn;
  const ringMotion = ringMotionClass(isOn, motion);
  const handleAnimationEnd = (event: AnimationEvent) => {
    if (motion && FINAL_KEYFRAMES[motion].includes(event.animationName)) onMotionEnd?.();
  };

  return (
    <span
      aria-hidden
      className="relative flex size-11 shrink-0"
      onAnimationEnd={handleAnimationEnd}
    >
      {isOn ? (
        <span
          className={cn(
            'absolute -inset-px rounded-full',
            colors.fill,
            isDrawing && 'motion-safe:animate-check-fill motion-reduce:animate-fade-in',
          )}
        />
      ) : null}
      <svg viewBox="0 0 44 44" className="relative size-11 overflow-visible">
        <circle
          cx="22"
          cy="22"
          r="20"
          fill="none"
          strokeWidth="2"
          className={cn(colors.base, isOn && colors.reducedRing)}
        />
        {previewRingClassName ? (
          <circle
            cx="22"
            cy="22"
            r="20"
            fill="none"
            strokeWidth="2"
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH}
            transform="rotate(-90 22 22)"
            className={cn(colors.ring, previewRingClassName)}
          />
        ) : null}
        <circle
          cx="22"
          cy="22"
          r="20"
          fill="none"
          strokeWidth="2"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={isOn && !ringMotion ? 0 : RING_LENGTH}
          transform="rotate(-90 22 22)"
          className={cn(colors.ring, ringMotion)}
        />
        {isOn ? (
          <path
            d={TICK}
            fill="none"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={TICK_LENGTH}
            className={cn(
              colors.tick,
              isDrawing && 'motion-safe:animate-check-tick motion-reduce:animate-fade-in',
            )}
          />
        ) : null}
        {!isOn && idleTickClassName ? (
          <path
            d={TICK}
            fill="none"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={idleTickClassName}
          />
        ) : null}
      </svg>
    </span>
  );
}
