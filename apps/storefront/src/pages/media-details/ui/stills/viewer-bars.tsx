'use client';

import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';

export const VIEWER_ACTION =
  'flex items-center justify-center rounded-full bg-white/12 text-white transition-[background-color,opacity] outline-none hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-white';
export const VIEWER_BUTTON = `${VIEWER_ACTION} pointer-events-auto size-11 pointer-fine:size-13`;
const SIDE_ARROW =
  'absolute top-1/2 hidden -translate-y-1/2 pointer-fine:flex aria-disabled:pointer-events-none aria-disabled:opacity-0';

interface ViewerBarsProps {
  isShown: boolean;
  index: number;
  lastIndex: number;
  total: number;
  source?: string;
  menu?: ReactNode;
  onStep: (by: number) => void;
  onClose: () => void;
}

export function ViewerBars({
  isShown,
  index,
  lastIndex,
  total,
  source,
  menu,
  onStep,
  onClose,
}: ViewerBarsProps) {
  const { dict } = useTranslation();
  const { previous, next, position } = dict.details.stills;
  const arrows = [
    { by: -1, label: previous, isAtEdge: index === 0, Icon: ChevronLeft, side: 'start-8' },
    { by: 1, label: next, isAtEdge: index === lastIndex, Icon: ChevronRight, side: 'end-8' },
  ] as const;

  return (
    <div
      inert={!isShown}
      className={cn(
        'absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none',
        !isShown && 'opacity-0',
      )}
    >
      <div className="absolute inset-x-0 top-0 grid grid-cols-[1fr_auto_1fr] items-center ps-[max(1rem,var(--safe-left))] pe-[max(1rem,var(--safe-right))] pt-[max(1rem,var(--safe-top))] pointer-fine:px-8 pointer-fine:pt-6">
        <button
          type="button"
          aria-label={dict.common.close}
          onClick={onClose}
          className={VIEWER_BUTTON}
        >
          <X aria-hidden className="size-5.5" />
        </button>
        <span
          aria-live="polite"
          className="rounded-full bg-black/45 px-3 py-1 text-[15px] font-semibold tabular-nums"
        >
          {interpolate(position, { number: index + 1, total })}
          {source ? <span className="font-normal text-white/80"> · {source}</span> : null}
        </span>
        {menu ? <span className="justify-self-end">{menu}</span> : null}
      </div>
      {lastIndex > 0
        ? arrows.map(({ by, label, isAtEdge, Icon, side }) => (
            <button
              key={by}
              type="button"
              aria-label={label}
              aria-disabled={isAtEdge}
              onClick={() => onStep(by)}
              className={cn(VIEWER_BUTTON, SIDE_ARROW, side)}
            >
              <Icon aria-hidden className="size-6" />
            </button>
          ))
        : null}
    </div>
  );
}
