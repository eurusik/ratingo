'use client';

import Link from 'next/link';
import { buttonVariants } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import {
  MAIN_LIBRARY_LISTS,
  libraryListRoute,
  showLibraryList,
  type MainLibraryList,
} from '@/entities/library';
import { useMainListCount } from '@/widgets/library-nav';
import { useTranslation } from '@/shared/i18n';
import { FadingScrollRow } from '@/shared/ui';

export function ListChips({ current }: { current: MainLibraryList }) {
  const { dict } = useTranslation();
  const countOf = useMainListCount();
  const counts = MAIN_LIBRARY_LISTS.map(countOf);
  const countedLists = counts.map((count) => (count === undefined ? 'plain' : 'counted')).join();

  return (
    <FadingScrollRow activeKey={current} contentKey={countedLists}>
      <nav aria-label={dict.my.listsLabel} className="w-max">
        <ul className="flex gap-2">
          {MAIN_LIBRARY_LISTS.map((list, index) => {
            const isCurrent = list === current;
            const count = counts[index];
            return (
              <li key={list} className="shrink-0">
                <Link
                  href={libraryListRoute(list)}
                  prefetch={false}
                  onNavigate={(event) => {
                    event.preventDefault();
                    showLibraryList(list, 'replace');
                  }}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    buttonVariants({ size: 'sm', variant: isCurrent ? 'primary' : 'outline' }),
                    'min-h-tap gap-1.5 rounded-full px-4 no-underline',
                  )}
                >
                  {dict.my.lists[list]}
                  {count === undefined ? null : (
                    <span className={cn('tabular-nums', isCurrent ? 'opacity-70' : 'text-muted')}>
                      {count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </FadingScrollRow>
  );
}
