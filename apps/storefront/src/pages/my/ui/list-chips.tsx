'use client';

import Link from 'next/link';
import { buttonVariants } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import {
  MAIN_LIBRARY_LISTS,
  libraryListRoute,
  listCount,
  showLibraryList,
  useLibraryCounts,
  type MainLibraryList,
} from '@/entities/library';
import { useTranslation } from '@/shared/i18n';
import { FadingScrollRow } from '@/shared/ui';

export function ListChips({ current }: { current: MainLibraryList }) {
  const { dict } = useTranslation();
  const counts = useLibraryCounts();

  return (
    <FadingScrollRow activeKey={current} contentKey={counts ? 'counted' : 'plain'}>
      <nav aria-label={dict.my.listsLabel} className="w-max">
        <ul className="flex gap-2">
          {MAIN_LIBRARY_LISTS.map((list) => {
            const isCurrent = list === current;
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
                  {counts ? (
                    <span className={cn('tabular-nums', isCurrent ? 'opacity-70' : 'text-muted')}>
                      {listCount(counts, list)}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </FadingScrollRow>
  );
}
