import { Skeleton } from '@heroui/react';
import { originalTitleLang } from '@/shared/lib';

const ORIGINAL_TITLE_BOX = '-mt-1 text-[15px] leading-snug md:-mt-1.5 md:text-xl';

export const ORIGINAL_TITLE_LAYOUT = `${ORIGINAL_TITLE_BOX} line-clamp-2 font-medium text-balance wrap-anywhere`;

interface OriginalTitleLineProps {
  title?: string;
  language?: string;
}

export function OriginalTitleLine({ title, language }: OriginalTitleLineProps) {
  if (!title) return null;
  return (
    <p
      lang={originalTitleLang(language)}
      translate="no"
      className={`${ORIGINAL_TITLE_LAYOUT} text-foreground/72 [text-shadow:0_0_12px_color-mix(in_oklab,var(--background)_80%,transparent)]`}
    >
      {title}
    </p>
  );
}

export function OriginalTitleLineSkeleton() {
  return (
    <div className={`${ORIGINAL_TITLE_BOX} flex h-[1lh] items-center`}>
      <Skeleton className="h-[0.75em] w-2/5 rounded-full opacity-60 md:w-1/3" />
    </div>
  );
}
