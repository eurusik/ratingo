import type { ReactNode } from 'react';

export const TOP_BAR_SLOT = 'flex size-11 shrink-0 items-center justify-center';

export function ReviewsTopBarFrame({ leading, title }: { leading: ReactNode; title: ReactNode }) {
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
