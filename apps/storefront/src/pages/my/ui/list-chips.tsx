'use client';

import {
  MAIN_LIBRARY_LISTS,
  libraryListRoute,
  showLibraryList,
  type MainLibraryList,
} from '@/entities/library';
import { useMainListCount } from '@/widgets/library-nav';
import { useTranslation } from '@/shared/i18n';
import { FadingScrollRow, LinkChip } from '@/shared/ui';

export function ListChips({ current }: { current: MainLibraryList }) {
  const { dict } = useTranslation();
  const countOf = useMainListCount();
  const counts = MAIN_LIBRARY_LISTS.map(countOf);
  const countedLists = counts.map((count) => (count === undefined ? 'plain' : 'counted')).join();

  return (
    <FadingScrollRow activeKey={current} contentKey={countedLists}>
      <nav aria-label={dict.my.listsLabel} className="w-max">
        <ul className="flex gap-2">
          {MAIN_LIBRARY_LISTS.map((list, index) => (
            <li key={list} className="shrink-0">
              <LinkChip
                href={libraryListRoute(list)}
                prefetch={false}
                onNavigate={(event) => {
                  event.preventDefault();
                  showLibraryList(list, 'replace');
                }}
                isCurrent={list === current}
                count={counts[index]}
              >
                {dict.my.lists[list]}
              </LinkChip>
            </li>
          ))}
        </ul>
      </nav>
    </FadingScrollRow>
  );
}
