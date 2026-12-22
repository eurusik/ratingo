import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';

export const LIST_ROW = 'flex min-h-13 w-full items-center gap-3.5';

export const ROW_ICON = 'flex size-7.5 shrink-0 items-center justify-center rounded-lg';

export const ACCOUNT_CARD = 'flex items-center gap-3.5 rounded-[20px] bg-surface p-4';

export function SettingsGroup({
  title,
  titleId,
  className,
  children,
}: {
  title: ReactNode;
  titleId: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={titleId} className={cn('flex flex-col gap-2', className)}>
      <h2
        id={titleId}
        className="mx-1 text-[13px] font-bold text-muted md:mx-0 md:text-[17px] md:font-extrabold md:text-foreground"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}
