'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { pendingTitleFor, shownOriginalTitle } from '@/shared/lib';
import { useTranslation, type Locale } from '@/shared/i18n';
import { DETAILS_HERO_TITLE, detailsHeroTitleClass } from '@/shared/ui';
import { ORIGINAL_TITLE_LAYOUT, OriginalTitleLineSkeleton } from './original-title-line';

function lineCountOf(element: HTMLElement): number {
  const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
  if (!lineHeight) return 1;
  return Math.max(1, Math.round(element.getBoundingClientRect().height / lineHeight));
}

function useLineCount() {
  const boxRef = useRef<HTMLDivElement>(null);
  const [lineCount, setLineCount] = useState(1);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setLineCount(lineCountOf(box));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return { boxRef, lineCount };
}

interface SkeletonLinesProps {
  text: string;
  className: string;
  barClassName: string;
}

function SkeletonLines({ text, className, barClassName }: SkeletonLinesProps) {
  const { boxRef, lineCount } = useLineCount();
  return (
    <div ref={boxRef} className={cn(className, 'relative')}>
      <span aria-hidden className="invisible">
        {text}
      </span>
      <div className="absolute inset-0 flex flex-col">
        {Array.from({ length: lineCount }, (_, line) => (
          <div key={line} className="flex h-[1lh] items-center">
            <Skeleton
              className={cn(barClassName, line > 0 && line === lineCount - 1 ? 'w-3/5' : 'w-full')}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

interface OriginalTitleSkeletonProps {
  title: string;
  originalTitle?: string | null;
  locale: Locale;
}

function OriginalTitleSkeleton({ title, originalTitle, locale }: OriginalTitleSkeletonProps) {
  if (originalTitle === undefined) return <OriginalTitleLineSkeleton />;
  const shown = shownOriginalTitle(title, originalTitle, locale);
  if (!shown) return null;
  return (
    <SkeletonLines
      text={shown}
      className={ORIGINAL_TITLE_LAYOUT}
      barClassName="h-[0.75em] rounded-full opacity-60"
    />
  );
}

export function PendingTitleSkeleton() {
  const pathname = usePathname() ?? '';
  const { locale } = useTranslation();
  const [arriving] = useState(() => pendingTitleFor(pathname));

  if (!arriving) {
    return (
      <>
        <Skeleton className={cn(DETAILS_HERO_TITLE, 'h-[1lh] w-4/5 rounded-lg md:w-2/3')} />
        <OriginalTitleLineSkeleton />
      </>
    );
  }

  return (
    <>
      <SkeletonLines
        text={arriving.title}
        className={detailsHeroTitleClass(arriving.title)}
        barClassName="h-[0.86lh] rounded-lg"
      />
      <OriginalTitleSkeleton
        title={arriving.title}
        originalTitle={arriving.originalTitle}
        locale={locale}
      />
    </>
  );
}
