import type { ElementType, ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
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
    className: 'w-53 [--mascot-overlap:10px] md:w-64 md:[--mascot-overlap:12px]',
  },
  calm: {
    pose: 'calm',
    opening: 'greeting',
    className: 'w-52 [--mascot-overlap:15px] md:w-63 md:[--mascot-overlap:18px]',
  },
  count: {
    pose: 'count',
    opening: 'greeting',
    className: 'w-40.5 [--mascot-overlap:10px] md:w-49 md:[--mascot-overlap:12px]',
  },
  curious: {
    pose: 'curious',
    opening: 'greeting',
    className: 'w-52 [--mascot-overlap:18px] md:w-63 md:[--mascot-overlap:22px]',
  },
  dream: {
    pose: 'dream',
    opening: 'greeting',
    className: 'w-36 [--mascot-overlap:14px] md:w-44 md:[--mascot-overlap:17px]',
  },
  joy: {
    pose: 'joy',
    opening: 'entrance',
    className: 'w-52 [--mascot-overlap:17px] md:w-63 md:[--mascot-overlap:21px]',
  },
  search: {
    pose: 'search',
    opening: 'greeting',
    className: 'w-36 [--mascot-overlap:11px] md:w-57 md:[--mascot-overlap:18px]',
  },
  sleep: {
    pose: 'sleep',
    opening: 'greeting',
    className: 'w-49 [--mascot-overlap:13px] md:w-60 md:[--mascot-overlap:16px]',
  },
  star: {
    pose: 'star',
    opening: 'greeting',
    className: 'w-44 [--mascot-overlap:10px] md:w-53.5 md:[--mascot-overlap:12px]',
  },
  wave: {
    pose: 'wave',
    opening: 'greeting',
    className: 'w-52 [--mascot-overlap:17px] md:w-63 md:[--mascot-overlap:21px]',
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
      <Mascot
        pose={pose}
        opening={opening}
        className={cn('z-1 mx-auto -mb-(--mascot-overlap)', className)}
      />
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
