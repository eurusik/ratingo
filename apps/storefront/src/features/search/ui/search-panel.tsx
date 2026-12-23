'use client';

import { useState, type ReactNode } from 'react';
import { GridList, GridListHeader, GridListSection, type PressEvent } from 'react-aria-components';
import {
  Autocomplete,
  Button,
  Kbd,
  SearchField,
  Spinner,
  headerVariants,
  listboxVariants,
} from '@heroui/react';
import { X } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { ImportProgress } from '@/entities/media';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { SegmentedFilter } from '@/shared/ui';
import { useCatalogSearch, type SearchFilter, type SearchResults } from '../model/catalog-search';
import { useOpenTitle, type SearchPlacement } from '../model/open-title';
import { useResultsKeyboard } from '../model/results-keyboard';
import { readPendingQuery } from '../model/search-dialog-state';
import { usePopularTitles } from '../model/popular-titles';
import { clearRecentTitles, forgetTitle, useRecentTitles } from '../model/recent-titles';
import type { SearchTitle } from '../model/search-title';
import { KeyboardHints } from './keyboard-hints';
import { TitleRow } from './title-row';

export type RenderTitleActions = (title: SearchTitle) => ReactNode;

const SEARCH_FILTERS: readonly SearchFilter[] = ['all', 'movie', 'show'];
const LIST_CLASS = listboxVariants({ className: 'p-0' });
const SECTION_HEADER_CLASS = headerVariants({
  className: 'px-2 pt-3 pb-1 text-sm font-bold text-muted',
});

interface SearchPanelProps {
  renderActions?: RenderTitleActions;
  onClose: () => void;
}

function RecentRemoveButton({ title }: { title: SearchTitle }) {
  const { dict } = useTranslation();

  return (
    <Button
      isIconOnly
      size="sm"
      variant="ghost"
      className="phone-tap-target"
      aria-label={interpolate(dict.search.removeRecent, { title: title.title })}
      onPress={() => forgetTitle(title)}
    >
      <X aria-hidden className="size-4" />
    </Button>
  );
}

function StatusMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-2 py-8 text-center text-sm wrap-anywhere text-muted">
      {children}
    </div>
  );
}

function ResultSections({
  results,
  renderActions,
}: {
  results: SearchResults;
  renderActions?: RenderTitleActions;
}) {
  const { dict } = useTranslation();

  if (results.titles.length === 0) return null;
  return (
    <GridListSection aria-label={dict.search.results}>
      {results.titles.map((title) => (
        <TitleRow
          key={title.key}
          title={title}
          trailing={title.isInCatalog ? renderActions?.(title) : undefined}
        />
      ))}
    </GridListSection>
  );
}

interface StartSectionsProps {
  recentTitles: readonly SearchTitle[];
  popularTitles: readonly SearchTitle[];
  renderActions?: RenderTitleActions;
}

function StartSections({ recentTitles, popularTitles, renderActions }: StartSectionsProps) {
  const { dict } = useTranslation();

  return (
    <>
      {recentTitles.length > 0 ? (
        <GridListSection aria-label={dict.search.recent}>
          {recentTitles.map((title) => (
            <TitleRow
              key={title.key}
              title={title}
              trailing={<RecentRemoveButton title={title} />}
            />
          ))}
        </GridListSection>
      ) : null}
      {popularTitles.length > 0 ? (
        <GridListSection>
          <GridListHeader className={SECTION_HEADER_CLASS}>{dict.search.popular}</GridListHeader>
          {popularTitles.map((title, index) => (
            <TitleRow
              key={title.key}
              title={title}
              rank={index + 1}
              trailing={renderActions?.(title)}
            />
          ))}
        </GridListSection>
      ) : null}
    </>
  );
}

type CatalogSearch = ReturnType<typeof useCatalogSearch>;

function noResultsText(search: CatalogSearch, filter: SearchFilter, dict: Dictionary): string {
  const copy =
    filter !== 'all' && search.results.hasOtherTypes
      ? dict.search.noResultsOfType[filter]
      : dict.search.noResults;
  return interpolate(copy, { query: search.term });
}

function searchAnnouncement(search: CatalogSearch, filter: SearchFilter, dict: Dictionary): string {
  if (!search.isActive) return '';
  if (search.isError) return dict.search.failed;
  if (search.isSearching) return dict.search.searching;
  const count = search.results.titles.length;
  if (count === 0) return noResultsText(search, filter, dict);
  const found = interpolate(dict.search.resultsCount, { count });
  const { searchedAs } = search.results;
  return searchedAs
    ? interpolate(dict.search.retypedResults, { query: searchedAs, results: found })
    : found;
}

export function SearchPanel({ renderActions, onClose }: SearchPanelProps) {
  const { dict } = useTranslation();
  const [query, setQuery] = useState(readPendingQuery);
  const [filter, setFilter] = useState<SearchFilter>('all');
  const search = useCatalogSearch(query, filter);
  const recentTitles = useRecentTitles();
  const popularTitles = usePopularTitles();
  const { open, retryImport, titleImport, cancelImport } = useOpenTitle(onClose);
  const resultTitles = search.results.titles;
  const shownSections: Array<[SearchPlacement['list'], readonly SearchTitle[]]> = search.isActive
    ? [['results', resultTitles]]
    : [
        ['recent', recentTitles],
        ['popular', popularTitles],
      ];
  const shownByKey = new Map(
    shownSections.flatMap(([list, titles]) =>
      titles.map(
        (title, index) => [title.key, { title, placement: { list, position: index + 1 } }] as const,
      ),
    ),
  );
  const { inputRef, listRef, onInputKeyDown } = useResultsKeyboard(() => {
    const [firstResult] = resultTitles;
    if (!firstResult || !search.showsResultsFor(query)) return false;
    open(firstResult, { list: 'results', position: 1 });
    return true;
  });

  if (titleImport) {
    return (
      <ImportProgress
        titleImport={titleImport}
        backLabel={dict.search.backToSearch}
        onRetry={() => retryImport(titleImport.title)}
        onBack={cancelImport}
      />
    );
  }

  const announcement = searchAnnouncement(search, filter, dict);

  const searchAllTypes = ({ pointerType }: PressEvent) => {
    setFilter('all');
    if (pointerType !== 'touch') inputRef.current?.focus();
  };

  const renderEmptyState = () => {
    if (!search.isActive) return null;
    if (search.isError) {
      return (
        <StatusMessage>
          {dict.search.failed}
          <Button
            size="sm"
            variant="secondary"
            className="phone-tap-target"
            onPress={() => void search.retry()}
          >
            {dict.common.retry}
          </Button>
        </StatusMessage>
      );
    }
    if (search.isSearching) {
      return (
        <StatusMessage>
          <Spinner size="sm" aria-hidden />
          {dict.search.searching}
        </StatusMessage>
      );
    }
    return (
      <StatusMessage>
        {noResultsText(search, filter, dict)}
        {search.results.hasOtherTypes ? (
          <Button
            size="sm"
            variant="secondary"
            className="phone-tap-target"
            onPress={searchAllTypes}
          >
            {dict.search.searchAll}
          </Button>
        ) : null}
      </StatusMessage>
    );
  };

  return (
    <div className="flex flex-col gap-3 md:min-h-96">
      <Autocomplete.Filter inputValue={query} onInputChange={setQuery}>
        <SearchField aria-label={dict.search.title} variant="secondary" autoFocus fullWidth>
          <SearchField.Group className="h-12">
            <SearchField.SearchIcon />
            <SearchField.Input
              ref={inputRef}
              onKeyDown={onInputKeyDown}
              placeholder={dict.search.placeholder}
              autoComplete="off"
              className="text-base"
            />
            <SearchField.ClearButton className="phone-tap-target" />
            <Kbd className="me-2 hidden md:inline-flex" aria-hidden>
              <Kbd.Content>esc</Kbd.Content>
            </Kbd>
          </SearchField.Group>
        </SearchField>
        {search.isActive ? (
          <SegmentedFilter
            label={dict.search.filterLabel}
            options={SEARCH_FILTERS.map((id) => ({ id, label: dict.search.filters[id] }))}
            value={filter}
            onChange={setFilter}
            className="px-0"
          />
        ) : null}
        {!search.isActive && recentTitles.length > 0 ? (
          <div className="-mb-3 flex items-center justify-between px-2">
            <span aria-hidden className="text-sm font-bold text-muted">
              {dict.search.recent}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="phone-tap-target"
              onPress={clearRecentTitles}
            >
              {dict.search.clearRecent}
            </Button>
          </div>
        ) : null}
        {search.isActive && search.results.searchedAs ? (
          <p
            className={cn(
              'px-2 text-sm break-words text-muted',
              !search.retypedQueryFor(query) && 'invisible',
            )}
          >
            {interpolate(dict.search.searchedAs, { query: search.results.searchedAs })}
          </p>
        ) : null}
        <GridList
          ref={listRef}
          aria-label={search.isActive ? dict.search.results : dict.search.title}
          className={LIST_CLASS}
          onAction={(key) => {
            const shown = shownByKey.get(String(key));
            if (shown) open(shown.title, shown.placement);
          }}
          renderEmptyState={renderEmptyState}
        >
          {search.isActive ? (
            <ResultSections results={search.results} renderActions={renderActions} />
          ) : (
            <StartSections
              recentTitles={recentTitles}
              popularTitles={popularTitles}
              renderActions={renderActions}
            />
          )}
        </GridList>
      </Autocomplete.Filter>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <KeyboardHints />
    </div>
  );
}
