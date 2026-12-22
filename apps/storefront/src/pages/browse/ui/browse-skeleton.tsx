'use client';

import { useParams } from 'next/navigation';
import { Skeleton } from '@heroui/react';
import { PosterGridSkeleton } from '@/entities/media';
import { useTranslation } from '@/shared/i18n';
import { currentYear } from '@/shared/lib';
import {
  DEFAULT_BROWSE_CATEGORY,
  findBrowseCategory,
  type BrowseCategory,
} from '../model/browse-category';
import { DEFAULT_BROWSE_STATE } from '../model/browse-state';
import { GENRE_SLUGS } from '../model/genres';
import { useBrowseNavigation } from '../model/use-browse-navigation';
import { yearPresets } from '../model/year-presets';
import { BrowseLayout } from './browse-layout';
import { PoolNav, TypeSwitch } from './browse-nav';

const TAG_WIDTHS = ['w-24', 'w-20', 'w-28', 'w-16', 'w-24', 'w-20', 'w-28'] as const;
const ANY_YEAR_TAGS = 1;

function cycledWidths(widths: readonly string[], count: number): string[] {
  return Array.from({ length: count }, (_, index) => widths[index % widths.length] ?? '');
}

function useLoadingCategory(): BrowseCategory {
  const category = useParams()?.category;
  const slug = typeof category === 'string' ? category : undefined;
  return (slug === undefined ? undefined : findBrowseCategory(slug)) ?? DEFAULT_BROWSE_CATEGORY;
}

function TagsSkeleton({ widths }: { widths: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from(widths, (width, index) => (
        <Skeleton key={index} className={`h-10 rounded-full ${width}`} />
      ))}
    </div>
  );
}

function FiltersPanelSkeleton({ category }: { category: BrowseCategory }) {
  const genreCount = GENRE_SLUGS[category.type].length;
  const yearCount = yearPresets(currentYear()).length + ANY_YEAR_TAGS;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-8 w-16 rounded-full" />
      </div>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-4 w-16 rounded-full" />
          <Skeleton className="h-3 w-24 rounded-full" />
          <TagsSkeleton widths={cycledWidths(TAG_WIDTHS, genreCount)} />
        </div>
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-4 w-24 rounded-full" />
          <TagsSkeleton widths={cycledWidths(TAG_WIDTHS, yearCount)} />
        </div>
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-4 w-20 rounded-full" />
          <Skeleton className="h-3 w-40 rounded-full" />
          <Skeleton className="h-10 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function BrowseSkeleton({ label }: { label: string }) {
  const { dict } = useTranslation();
  const category = useLoadingCategory();
  const { shown, open } = useBrowseNavigation({
    slug: category.slug,
    state: DEFAULT_BROWSE_STATE,
  });
  const shownCategory = findBrowseCategory(shown.slug) ?? category;
  const { isFilterable } = category;

  return (
    <div className="flex flex-col pb-10">
      <span role="status" className="sr-only">
        {label}
      </span>
      <BrowseLayout
        typeSwitch={<TypeSwitch category={shownCategory} state={shown.state} onOpen={open} />}
        pools={<PoolNav category={shownCategory} state={shown.state} onOpen={open} />}
        filtersButton={
          isFilterable ? <Skeleton className="h-10 w-10 rounded-full sm:w-28" /> : undefined
        }
        filtersPanel={isFilterable ? <FiltersPanelSkeleton category={category} /> : undefined}
        summary={
          <p className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug text-muted">
            {dict.browse.pools[category.pool].caption}
          </p>
        }
        sort={<Skeleton className="h-5 w-40 shrink-0 rounded-full" />}
        results={<PosterGridSkeleton hasSidebar={isFilterable} />}
      />
    </div>
  );
}
