'use client';

import { useQueries } from '@tanstack/react-query';
import { Button } from '@heroui/react';
import { interpolate, useTranslation } from '@/shared/i18n';
import { MASCOT_CARD_ACTION, MascotCard } from '@/shared/ui';
import type { BrowseCategory } from '../model/browse-category';
import { removalLabel, useCountLabel } from '../model/browse-labels';
import { browseCountQuery } from '../model/browse-queries';
import { NO_FILTERS, type BrowseFilters, type BrowseState } from '../model/browse-state';
import { bestRemoval, filterRemovals } from '../model/filter-removals';
import type { YearPreset } from '../model/year-presets';

const MAX_SUGGESTION_CHECKS = 5;
const CARD_AREA = 'py-8';

interface EmptyResultsProps {
  category: BrowseCategory;
  state: BrowseState;
  yearPresets: readonly YearPreset[];
  onChangeFilters: (next: BrowseFilters) => void;
}

export function EmptyResults({ category, state, yearPresets, onChangeFilters }: EmptyResultsProps) {
  const { dict } = useTranslation();
  const labels = dict.browse.empty;
  const countLabel = useCountLabel(category.type);
  const candidates = filterRemovals(state.filters).slice(0, MAX_SUGGESTION_CHECKS);
  const totals = useQueries({
    queries: candidates.map((removal) =>
      browseCountQuery(category.slug, { sort: state.sort, filters: removal.next }),
    ),
  });
  const best = bestRemoval(
    candidates.map((removal, index) => ({ removal, total: totals[index]?.data ?? 0 })),
  );

  if (candidates.length === 0) {
    return (
      <div className={CARD_AREA}>
        <MascotCard mascot="curiousSmall" title={labels.title} text={labels.plain} />
      </div>
    );
  }

  return (
    <div className={CARD_AREA}>
      <MascotCard mascot="curiousSmall" title={labels.title} text={labels.body}>
        <div aria-live="polite" className="flex min-h-14">
          {best ? (
            <Button
              variant="primary"
              fullWidth
              className="h-auto min-h-14 flex-col gap-0.5 rounded-full py-2"
              onPress={() => onChangeFilters(best.removal.next)}
            >
              <span className="text-[15px] font-bold">
                {interpolate(labels.remove, {
                  label: removalLabel(dict, yearPresets, best.removal),
                })}
              </span>
              <span className="text-xs font-normal opacity-85">
                {interpolate(labels.result, { result: countLabel(best.total) })}
              </span>
            </Button>
          ) : null}
        </div>
        <Button
          variant="secondary"
          className={`${MASCOT_CARD_ACTION} text-foreground`}
          onPress={() => onChangeFilters(NO_FILTERS)}
        >
          {labels.reset}
        </Button>
      </MascotCard>
    </div>
  );
}
