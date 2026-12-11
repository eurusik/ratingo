'use client';

import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';

export type CheckLook = 'idle' | 'marked' | 'failed';

interface UpNextCheckProps {
  look: CheckLook;
  isPopping: boolean;
  label: string;
  isDisabled: boolean;
  onCheck: () => void;
}

const TICK = 'M15.5 22.5l4.5 4.5 9-9.5';
const CENTER = 'origin-[22px_22px]';

const PRESS =
  'transition-transform duration-180 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[pressed=true]:[transform:scale(0.88)] motion-reduce:transition-none motion-reduce:data-[pressed=true]:[transform:none]';

export function UpNextCheck({ look, isPopping, label, isDisabled, onCheck }: UpNextCheckProps) {
  const isMarked = look === 'marked';

  return (
    <Button
      isIconOnly
      variant="ghost"
      aria-label={label}
      aria-pressed={isMarked}
      isDisabled={isDisabled}
      onPress={onCheck}
      className={cn(
        'size-11 shrink-0 rounded-full bg-transparent p-0 text-foreground hover:bg-foreground/8 data-[disabled=true]:opacity-100',
        PRESS,
        isPopping && 'motion-safe:animate-check-pop',
      )}
    >
      <svg aria-hidden viewBox="0 0 44 44" className="size-11 overflow-visible">
        <circle
          cx="22"
          cy="22"
          r="20"
          fill="none"
          strokeWidth="2"
          className={cn(
            'transition-[stroke] duration-240',
            isMarked ? 'stroke-success' : 'stroke-muted',
          )}
        />
        {look === 'idle' ? null : (
          <circle
            cx="22"
            cy="22"
            r="20"
            fill="none"
            strokeWidth="2"
            strokeDasharray="126"
            transform="rotate(-90 22 22)"
            className={cn(
              'stroke-success motion-reduce:hidden',
              isMarked
                ? 'motion-safe:animate-check-ring-draw'
                : 'motion-safe:animate-check-ring-undraw',
            )}
          />
        )}
        {isMarked ? (
          <>
            <circle
              cx="22"
              cy="22"
              r="21"
              className={cn(
                'fill-success motion-safe:animate-check-fill motion-reduce:animate-fade-in',
                CENTER,
              )}
            />
            <path
              d={TICK}
              fill="none"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="24"
              className="stroke-success-foreground motion-safe:animate-check-tick motion-reduce:animate-fade-in"
            />
          </>
        ) : (
          <path
            d={TICK}
            fill="none"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-current"
          />
        )}
      </svg>
    </Button>
  );
}
