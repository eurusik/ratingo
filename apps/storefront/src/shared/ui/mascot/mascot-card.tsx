import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { Mascot } from './mascot';
import type { MascotPose } from './mascot-art';

const SEATS = {
  calm: 'w-52 [--mascot-overlap:15px] md:w-63 md:[--mascot-overlap:18px]',
  curious: 'w-52 [--mascot-overlap:18px] md:w-63 md:[--mascot-overlap:22px]',
  curiousSmall: 'w-35 [--mascot-overlap:12px] md:w-43 md:[--mascot-overlap:15px]',
  sleep: 'w-49 [--mascot-overlap:13px] md:w-60 md:[--mascot-overlap:16px]',
} as const;

type Seat = keyof typeof SEATS;

const SEAT_POSES: Record<Seat, MascotPose> = {
  calm: 'calm',
  curious: 'curious',
  curiousSmall: 'curious',
  sleep: 'sleep',
};

export const MASCOT_CARD_ACTION = 'h-12 w-full rounded-full text-[15px] font-bold no-underline';

export interface MascotCardProps {
  mascot: Seat;
  title: string;
  titleAs?: 'h2' | 'h3';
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
  return (
    <div className="mx-auto w-full max-w-105">
      <Mascot
        pose={SEAT_POSES[mascot]}
        hasEntrance
        className={cn('z-1 mx-auto -mb-(--mascot-overlap)', SEATS[mascot])}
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
