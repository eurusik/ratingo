import type { ElementType, ReactNode } from 'react';
import type { MascotOpening } from './engine/pose';
import { Mascot } from './mascot';
import type { MascotPose } from './mascot-art';

interface Seat {
  pose: MascotPose;
  opening?: MascotOpening;
  className: string;
}

const SEATS = {
  box: {
    pose: 'box',
    opening: 'greeting',
    className: 'w-48.5 md:w-59',
  },
  calm: {
    pose: 'calm',
    opening: 'greeting',
    className: 'w-55 md:w-67',
  },
  count: {
    pose: 'count',
    opening: 'greeting',
    className: 'w-40.5 md:w-49',
  },
  curious: {
    pose: 'curious',
    opening: 'greeting',
    className: 'w-51.5 md:w-62.5',
  },
  dream: {
    pose: 'dream',
    opening: 'greeting',
    className: 'w-41 md:w-50',
  },
  joy: {
    pose: 'joy',
    opening: 'entrance',
    className: 'w-50.5 md:w-61.5',
  },
  plane: {
    pose: 'plane',
    opening: 'greeting',
    className: 'w-57 md:w-69.5',
  },
  search: {
    pose: 'search',
    opening: 'greeting',
    className: 'w-36 md:w-60',
  },
  sleep: {
    pose: 'sleep',
    opening: 'greeting',
    className: 'w-54 md:w-65.5',
  },
  stamp: {
    pose: 'stamp',
    opening: 'greeting',
    className: 'w-41 md:w-50',
  },
  star: {
    pose: 'star',
    opening: 'greeting',
    className: 'w-47 md:w-57.5',
  },
  wave: {
    pose: 'wave',
    opening: 'greeting',
    className: 'w-49.5 md:w-60',
  },
} as const satisfies Record<string, Seat>;

export const MASCOT_CARD_ACTION = 'h-12 w-full rounded-full text-[15px] font-bold no-underline';

export interface MascotCardProps {
  mascot: keyof typeof SEATS;
  title: string;
  titleAs?: ElementType<{ className: string; children: ReactNode }>;
  text?: string;
  children?: ReactNode;
}

export function MascotCard({
  mascot,
  title,
  titleAs: Title = 'h2',
  text,
  children,
}: MascotCardProps) {
  const { pose, opening, className }: Seat = SEATS[mascot];

  return (
    <div className="mx-auto w-full max-w-105">
      <div className="relative z-1 -mb-(--mascot-overlap) flex min-h-(--mascot-stage,0px) items-end justify-center [--mascot-overlap:10px] md:[--mascot-overlap:12px]">
        <Mascot pose={pose} opening={opening} className={className} />
      </div>
      <div className="rounded-[32px] bg-surface px-6 pt-8 pb-6 text-center">
        <Title className="text-xl font-extrabold tracking-tight text-balance">{title}</Title>
        {text ? (
          <p className="mt-2 text-[15px] leading-relaxed text-pretty text-muted">{text}</p>
        ) : null}
        {children ? <div className="mt-5 flex flex-col gap-2.5">{children}</div> : null}
      </div>
    </div>
  );
}
