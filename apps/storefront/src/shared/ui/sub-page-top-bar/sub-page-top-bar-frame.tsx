import type { ReactNode } from 'react';

export const SUB_PAGE_TITLE = 'text-2xl font-extrabold tracking-tight md:text-3xl';

export const BELOW_SUB_PAGE_TOP_BAR =
  '[--sticky-toolbar-top:calc(var(--safe-top)+3.5rem+1px)] md:[--sticky-toolbar-top:var(--safe-top)]';

export const SUB_PAGE_TOP_BAR_SLOT = 'flex size-11 shrink-0 items-center justify-center';

export function SubPageTopBarFrame({ leading, title }: { leading: ReactNode; title: ReactNode }) {
  return (
    <div
      data-top-bar
      data-glass-bar
      className="sticky top-0 z-30 -mt-(--page-top) border-b border-separator bg-background/85 pt-safe-top pr-safe-right pl-safe-left backdrop-blur-xl md:hidden"
    >
      <div className="flex h-14 items-center gap-2.5 px-4">
        {leading}
        <span className="flex min-w-0 flex-1 justify-center">{title}</span>
        <span aria-hidden className="size-11 shrink-0" />
      </div>
    </div>
  );
}
