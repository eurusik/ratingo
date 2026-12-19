import { Skeleton } from '@heroui/react';
import type { SecondaryTitle } from '@/shared/lib';

const SECONDARY_TITLE_BOX = '-mt-1 text-[15px] leading-snug md:-mt-1.5 md:text-xl';

export const SECONDARY_TITLE_LAYOUT = `${SECONDARY_TITLE_BOX} line-clamp-2 font-medium text-balance wrap-anywhere`;

export function SecondaryTitleLine({ line }: { line?: SecondaryTitle }) {
  if (!line) return null;
  return (
    <p
      lang={line.lang}
      translate="no"
      className={`${SECONDARY_TITLE_LAYOUT} text-foreground/72 [text-shadow:0_0_12px_color-mix(in_oklab,var(--background)_80%,transparent)]`}
    >
      {line.text}
    </p>
  );
}

export function SecondaryTitleLineSkeleton() {
  return (
    <div className={`${SECONDARY_TITLE_BOX} flex h-[1lh] items-center`}>
      <Skeleton className="h-[0.75em] w-2/5 rounded-full opacity-60 md:w-1/3" />
    </div>
  );
}
