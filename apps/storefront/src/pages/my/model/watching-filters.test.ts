import fc from 'fast-check';
import type { LibraryTitle } from './library-title';
import {
  WATCHING_FILTERS,
  filterCounts,
  firstFilledFilter,
  groupByKind,
  groupByKindInOrder,
  visibleWatchingItems,
  type WatchingItem,
  type WatchingKind,
} from './watching-filters';

const KINDS: readonly WatchingKind[] = ['fresh', 'next', 'waiting', 'paused', 'dropped'];

function title(id: string, name = `Show ${id}`): LibraryTitle {
  return { mediaItemId: id, type: 'show', slug: id, title: name };
}

function item(kind: WatchingKind, id: string, name?: string): WatchingItem {
  if (kind === 'fresh') {
    return {
      kind,
      title: title(id, name),
      showRecordId: `record-${id}`,
      isNewSeason: false,
      episode: { episodeId: `ep-${id}`, seasonNumber: 1, episodeNumber: 2 },
    };
  }
  if (kind === 'next') return { kind, title: title(id, name), watched: 1, total: 4, rewatch: null };
  return { kind, title: title(id, name) };
}

const itemsArbitrary = fc
  .array(fc.constantFrom(...KINDS))
  .map((kinds) => kinds.map((kind, index) => item(kind, String(index))));

describe('watching filters', () => {
  it('counts every item in exactly one filter', () => {
    fc.assert(
      fc.property(itemsArbitrary, (items) => {
        const counts = filterCounts(items);
        const total = WATCHING_FILTERS.reduce((sum, filter) => sum + counts[filter], 0);
        expect(total).toBe(items.length);
      }),
    );
  });

  it('opens the first filter that has titles', () => {
    expect(firstFilledFilter({ episodes: 0, waiting: 3, postponed: 1 })).toBe('waiting');
    expect(firstFilledFilter({ episodes: 0, waiting: 0, postponed: 0 })).toBe('episodes');
  });

  it('groups new and next episodes under one filter and both shelves under another', () => {
    const items = [
      item('fresh', 'a'),
      item('next', 'b'),
      item('paused', 'c'),
      item('dropped', 'd'),
    ];

    expect(visibleWatchingItems(items, { filter: 'episodes', isSearching: false })).toEqual(
      items.slice(0, 2),
    );
    expect(visibleWatchingItems(items, { filter: 'postponed', isSearching: false })).toEqual(
      items.slice(2),
    );
    expect(visibleWatchingItems(items, { filter: 'waiting', isSearching: false })).toEqual([]);
  });

  it('shows every found title across filters while searching', () => {
    const items = [item('fresh', 'a'), item('dropped', 'b'), item('waiting', 'c')];

    expect(
      visibleWatchingItems(items, { filter: 'episodes', isSearching: true }).map(
        (row) => row.title.mediaItemId,
      ),
    ).toEqual(['a', 'b', 'c']);
  });

  it('keeps every item when grouping consecutive kinds', () => {
    fc.assert(
      fc.property(itemsArbitrary, (items) => {
        const groups = groupByKind(items);
        expect(groups.flatMap((group) => group.rows)).toEqual(items);
        groups.forEach((group, index) => {
          expect(group.kind).not.toBe(groups[index + 1]?.kind);
        });
      }),
    );
  });
});

describe('groupByKindInOrder', () => {
  it('keeps every item and orders the groups by their first item', () => {
    fc.assert(
      fc.property(itemsArbitrary, (items) => {
        const groups = groupByKindInOrder(items);
        const firstKinds = [...new Set(items.map((entry) => entry.kind))];

        expect(groups.map((group) => group.kind)).toEqual(firstKinds);
        expect(groups.flatMap((group) => group.rows)).toHaveLength(items.length);
        groups.forEach((group) => {
          expect(group.rows).toEqual(items.filter((entry) => entry.kind === group.kind));
        });
      }),
    );
  });
});
