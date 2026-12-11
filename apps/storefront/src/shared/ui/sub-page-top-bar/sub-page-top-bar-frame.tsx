import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';

export const SUB_PAGE_TITLE = 'text-2xl font-extrabold tracking-tight md:text-3xl';

export const BELOW_SUB_PAGE_TOP_BAR =
  '[--sticky-toolbar-top:calc(var(--safe-top)+3.5rem)] md:[--sticky-toolbar-top:var(--safe-top)]';

export const SUB_PAGE_TOP_BAR_SLOT = 'flex size-11 shrink-0 items-center justify-center';

export interface SubPageTopBarFrameProps {
  leading: ReactNode;
  title: ReactNode;
  hasToolbarBelow?: boolean;
}

export function SubPageTopBarFrame({
  leading,
  title,
  hasToolbarBelow = false,
}: SubPageTopBarFrameProps) {
  return (
    <div
      data-top-bar
      data-glass-bar
      className={cn(
        'sticky top-0 z-30 -mt-(--page-top) pt-safe-top pr-safe-right pl-safe-left md:hidden',
        hasToolbarBelow
          ? 'bg-background'
          : 'border-b border-separator bg-background/85 backdrop-blur-xl',
      )}
    >
      <div className="flex h-14 items-center gap-2.5 px-4">
        {leading}
        <span className="flex min-w-0 flex-1 justify-center">{title}</span>
        <span aria-hidden className="size-11 shrink-0" />
      </div>
    </div>
  );
}
