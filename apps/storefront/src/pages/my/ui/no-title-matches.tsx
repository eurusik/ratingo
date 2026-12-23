'use client';

import { Button } from '@heroui/react';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { EMPTY_STATE_ACTION, EmptyState } from '@/shared/ui';
import type { TypeFilter } from '../model/plan-order';

interface NoTitleMatchesProps {
  filter: TypeFilter;
  term: string | undefined;
  filterCopy: Dictionary['my']['plan']['filterEmpty'];
  onSearchAll: () => void;
}

export function NoTitleMatches({ filter, term, filterCopy, onSearchAll }: NoTitleMatchesProps) {
  const { dict } = useTranslation();
  const copy = dict.my.search;

  if (term === undefined) return filter === 'all' ? null : <EmptyState {...filterCopy[filter]} />;
  if (filter === 'all') {
    return (
      <EmptyState title={interpolate(copy.noMatches, { query: term })} text={copy.noMatchesText} />
    );
  }
  return (
    <EmptyState
      title={interpolate(dict.search.noResultsOfType[filter], { query: term })}
      action={
        <Button variant="secondary" className={EMPTY_STATE_ACTION} onPress={onSearchAll}>
          {dict.search.searchAll}
        </Button>
      }
    />
  );
}
