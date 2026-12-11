'use client';

import {
  MAIN_LIBRARY_LISTS,
  libraryListRoute,
  showLibraryList,
  type MainLibraryList,
} from '@/entities/library';
import { useMainListCount } from '@/widgets/library-nav';
import { useTranslation } from '@/shared/i18n';
import { ChipNav } from '@/shared/ui';

export function ListChips({ current }: { current: MainLibraryList }) {
  const { dict } = useTranslation();
  const countOf = useMainListCount();

  return (
    <ChipNav
      label={dict.my.listsLabel}
      current={current}
      items={MAIN_LIBRARY_LISTS.map((list) => ({
        key: list,
        href: libraryListRoute(list),
        prefetch: false,
        onNavigate: (event) => {
          event.preventDefault();
          showLibraryList(list, 'replace');
        },
        count: countOf(list),
        label: dict.my.lists[list],
      }))}
    />
  );
}
