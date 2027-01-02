import type { ReactNode } from 'react';
import { buttonVariants } from '@heroui/react';
import { BackLink } from '../back-link/back-link';
import { Mascot } from '../mascot';

const MASCOT_OPENINGS = { grumpy: 'entrance', offline: 'greeting' } as const;

export const ERROR_STATE_TITLE =
  'text-2xl font-extrabold tracking-tight text-balance md:text-[32px]';
export const ERROR_STATE_TEXT = 'text-[15px] leading-normal text-pretty text-muted md:text-base';

export const ERROR_STATE_ACTION =
  'h-12 w-full rounded-full px-5 text-[15px] font-bold no-underline md:w-auto';
export const ERROR_STATE_LINK = buttonVariants({
  variant: 'secondary',
  size: 'lg',
  className: `${ERROR_STATE_ACTION} text-foreground`,
});

export function ErrorStateLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <BackLink fallbackHref={href} returnsOnlyToFallback className={ERROR_STATE_LINK}>
      {children}
    </BackLink>
  );
}

interface ErrorStateProps {
  mascot: keyof typeof MASCOT_OPENINGS;
  title: string;
  text: string;
  titleAs?: 'h1' | 'h2';
  announce?: 'alert' | 'status';
  actions?: ReactNode;
  footnote?: ReactNode;
}

export function ErrorState({
  mascot,
  title,
  text,
  titleAs: Title = 'h1',
  announce = 'alert',
  actions,
  footnote,
}: ErrorStateProps) {
  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col items-center justify-center gap-4.5 px-4 py-16 text-center md:min-h-0 md:max-w-xl md:justify-start md:gap-5 md:pt-28">
      <Mascot pose={mascot} opening={MASCOT_OPENINGS[mascot]} className="w-57 md:w-69" />
      <div role={announce} className="flex flex-col gap-1.5">
        <Title className={ERROR_STATE_TITLE}>{title}</Title>
        <p className={ERROR_STATE_TEXT}>{text}</p>
      </div>
      {actions ? (
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:gap-2.5">{actions}</div>
      ) : null}
      {footnote ? (
        <p className="text-xs text-muted tabular-nums md:text-[13px]">{footnote}</p>
      ) : null}
    </div>
  );
}
