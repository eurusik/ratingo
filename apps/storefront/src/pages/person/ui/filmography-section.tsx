'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import { PosterTileSkeleton, posterGridClass } from '@/entities/media';
import type { CreditGroup, PersonCredit, PersonGroupSummary, PersonPage } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  GhostSelectMenu,
  SectionError,
  SectionHeader,
  SegmentedFilter,
  ShowMore,
} from '@/shared/ui';
import { FILMOGRAPHY_PAGE_SIZE } from '../model/filmography-paging';
import { toCreditTile, type CreditTile } from '../model/person-credits';
import {
  CREDIT_SORTS,
  CREDIT_TYPES,
  defaultFilters,
  useFilmography,
  type CreditTypeFilter,
  type FilmographyFilters,
} from '../model/use-filmography';
import { CreditPosterTile } from './credit-poster-tile';
import {
  FILMOGRAPHY_BODY,
  FILMOGRAPHY_CHIPS_AREA,
  FILMOGRAPHY_HEAD,
  FILMOGRAPHY_HEADER_AREA,
  FILMOGRAPHY_MENUS_AREA,
  FILMOGRAPHY_SECTION,
} from './filmography-layout';

const SECTION_ID = 'person-filmography';
const HIGH_PRIORITY_TILES = 3;

function creditsOfType(summary: PersonGroupSummary | undefined, type: CreditTypeFilter): number {
  if (!summary) return 0;
  if (type === 'movie') return summary.movies;
  if (type === 'show') return summary.shows;
  return summary.total;
}

function expectedTiles(total: number, loaded: number): number {
  return Math.max(0, Math.min(FILMOGRAPHY_PAGE_SIZE, total - loaded));
}

function TileSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <li key={`loading-${index}`} aria-hidden>
      <PosterTileSkeleton />
    </li>
  ));
}

interface FilmographyMenusProps {
  filters: FilmographyFilters;
  hasTypeChoice: boolean;
  onChange: (next: Partial<FilmographyFilters>) => void;
}

function FilmographyMenus({ filters, hasTypeChoice, onChange }: FilmographyMenusProps) {
  const { dict } = useTranslation();
  const labels = dict.personPage;

  return (
    <div className={FILMOGRAPHY_MENUS_AREA}>
      {hasTypeChoice ? (
        <GhostSelectMenu
          label={labels.type.label}
          options={CREDIT_TYPES.map((type) => ({ id: type, label: labels.type[type] }))}
          value={filters.type}
          onChange={(type) => onChange({ type })}
        />
      ) : null}
      <div className="ms-auto md:ms-0">
        <GhostSelectMenu
          label={labels.sort.label}
          options={CREDIT_SORTS.map((sort) => ({
            id: sort,
            label: labels.sort[sort].label,
            hint: labels.sort[sort].hint,
          }))}
          value={filters.sort}
          onChange={(sort) => onChange({ sort })}
          icon={<ArrowUpDown aria-hidden className="size-4 text-muted" />}
          popoverClassName="min-w-64"
        />
      </div>
    </div>
  );
}

type FilmographyQuery = ReturnType<typeof useFilmography>['query'];

type BodyState = 'failed' | 'grid' | 'empty';

function bodyStateOf(query: FilmographyQuery, hasTiles: boolean, isAwaiting: boolean): BodyState {
  if (query.isError && !query.isFetchNextPageError) return 'failed';
  return query.isPending || isAwaiting || hasTiles ? 'grid' : 'empty';
}

interface FilmographyBodyProps {
  query: FilmographyQuery;
  tiles: readonly CreditTile[];
  isAwaitingVisibleTitles: boolean;
  loadingTiles: number;
  group: CreditGroup;
  groupLabel: string;
  resetKey: string;
}

function FilmographyBody({
  query,
  tiles,
  isAwaitingVisibleTitles,
  loadingTiles,
  group,
  groupLabel,
  resetKey,
}: FilmographyBodyProps) {
  const { dict } = useTranslation();
  const state = bodyStateOf(query, tiles.length > 0, isAwaitingVisibleTitles);
  const loadMore = () => void query.fetchNextPage({ cancelRefetch: false });

  return (
    <div className={FILMOGRAPHY_BODY}>
      {state === 'failed' ? (
        <SectionError
          title={dict.personPage.filterFailed}
          onRetry={() => void query.refetch()}
          isRetrying={query.isRefetching}
        />
      ) : null}
      {state === 'grid' ? (
        <ul
          aria-label={interpolate(dict.personPage.filmographyLabel, { group: groupLabel })}
          className={posterGridClass(false)}
        >
          {tiles.map((tile, index) => (
            <li key={tile.key}>
              <CreditPosterTile
                tile={tile}
                group={group}
                loadPriority={index < HIGH_PRIORITY_TILES ? 'eager' : 'lazy'}
              />
            </li>
          ))}
          {query.isPending || query.isFetchingNextPage ? (
            <TileSkeletons count={loadingTiles} />
          ) : null}
        </ul>
      ) : null}
      {state === 'empty' ? <p className="text-sm text-muted">{dict.personPage.noMatches}</p> : null}
      {query.isFetchNextPageError ? (
        <SectionError
          title={dict.personPage.loadMoreFailed}
          onRetry={loadMore}
          isRetrying={query.isFetchingNextPage}
        />
      ) : (
        <ShowMore
          key={resetKey}
          hasMore={query.hasNextPage}
          isLoading={query.isFetchingNextPage}
          label={dict.personPage.loadMore}
          loadingLabel={dict.personPage.loadingMore}
          rearmKey={query.data?.pages.length ?? 0}
          onMore={loadMore}
        />
      )}
    </div>
  );
}

interface FilmographySectionProps {
  person: PersonPage;
  groups: readonly PersonGroupSummary[];
  startGroup: CreditGroup;
  hidden: readonly PersonCredit[];
  loadedAt: number;
}

export function FilmographySection({
  person,
  groups,
  startGroup,
  hidden,
  loadedAt,
}: FilmographySectionProps) {
  const { dict } = useTranslation();
  const [filters, setFilters] = useState(() => defaultFilters(startGroup));
  const { query, credits } = useFilmography({
    person,
    filters,
    hidden,
    loadedAt,
  });
  const tiles = useMemo(() => credits.map((credit) => toCreditTile(credit, dict)), [credits, dict]);
  const summary = groups.find((group) => group.group === filters.group);
  const hasTypeChoice = Boolean(summary && summary.movies > 0 && summary.shows > 0);
  const expected = creditsOfType(summary, filters.type);
  const filtersKey = `${filters.group}:${filters.type}:${filters.sort}`;
  const isAwaitingVisibleTitles =
    !query.isPending && tiles.length === 0 && query.hasNextPage && !query.isFetchNextPageError;
  const { fetchNextPage, isFetchingNextPage } = query;

  useEffect(() => {
    if (isAwaitingVisibleTitles && !isFetchingNextPage)
      void fetchNextPage({ cancelRefetch: false });
  }, [isAwaitingVisibleTitles, isFetchingNextPage, fetchNextPage]);

  const changeFilters = (next: Partial<FilmographyFilters>) =>
    setFilters((current) => ({ ...current, ...next }));

  return (
    <section
      data-person-block="filmography"
      aria-labelledby={SECTION_ID}
      aria-busy={query.isFetching}
      className={FILMOGRAPHY_SECTION}
    >
      <div className={FILMOGRAPHY_HEAD}>
        <div className={FILMOGRAPHY_HEADER_AREA}>
          <SectionHeader id={SECTION_ID} title={dict.personPage.filmography} />
        </div>
        {groups.length > 1 ? (
          <div className={FILMOGRAPHY_CHIPS_AREA}>
            <SegmentedFilter
              label={dict.personPage.role}
              options={groups.map((group) => ({
                id: group.group,
                label: dict.person.groups[group.group],
                count: group.total,
              }))}
              value={filters.group}
              onChange={(group) => changeFilters({ group, type: 'all' })}
              isScrollable
              isProminent
            />
          </div>
        ) : null}
        <FilmographyMenus
          filters={filters}
          hasTypeChoice={hasTypeChoice}
          onChange={changeFilters}
        />
      </div>
      <FilmographyBody
        query={query}
        tiles={tiles}
        isAwaitingVisibleTitles={isAwaitingVisibleTitles}
        loadingTiles={expectedTiles(expected, tiles.length)}
        group={filters.group}
        groupLabel={dict.person.groups[filters.group]}
        resetKey={filtersKey}
      />
    </section>
  );
}
