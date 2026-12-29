'use client';

import { useEffect, useState } from 'react';
import { Button } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import { finishGuideStep, useGuideStep } from '@/entities/team-role';
import { useTranslation } from '@/shared/i18n';
import { onNavigationTransitionEnd, useMountedOnceOpened } from '@/shared/lib';

const SIDE = {
  below: {
    bubble: 'top-[calc(100%+4px)] right-4 origin-top-right',
    arrow: '-top-1.5',
  },
  above: {
    bubble: '-right-1.5 bottom-[calc(100%+12px)] origin-bottom-right',
    arrow: '-bottom-1.5',
  },
} as const;

export function FixHint({ side }: { side: keyof typeof SIDE }) {
  const { dict } = useTranslation();
  const copy = dict.fixText.hint;
  const { canModerate } = useAuth();
  const isDue = useGuideStep('hint') && canModerate;
  const [hasArrived, setHasArrived] = useState(false);
  useEffect(() => onNavigationTransitionEnd(() => setHasArrived(true)), []);
  if (!useMountedOnceOpened(isDue)) return null;

  return (
    <div
      role="note"
      className={cn(
        'absolute z-40 flex w-68 flex-col gap-3 rounded-3xl bg-overlay p-4 text-start text-foreground shadow-overlay transition-[opacity,scale,visibility] duration-200 ease-out motion-reduce:transition-none',
        SIDE[side].bubble,
        (!isDue || !hasArrived) && 'invisible scale-95 opacity-0',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute right-6.5 size-3.5 rotate-45 rounded-[3px] bg-overlay',
          SIDE[side].arrow,
        )}
      />
      <p className="text-[15px] leading-snug">
        <b className="block font-bold">{copy.title}</b>
        <span className="text-muted">{copy.text}</span>
      </p>
      <Button
        size="sm"
        variant="tertiary"
        onPress={() => finishGuideStep('hint')}
        className="min-h-tap self-start font-semibold md:min-h-9"
      >
        {copy.gotIt}
      </Button>
    </div>
  );
}
