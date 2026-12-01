import type { ImportItem } from './import-item';
import type { ImportFile } from './import-file';
import { filterItems, summarizeImport, uniqueItems } from './import-summary';

const FILES: ImportFile[] = [
  {
    id: 'r',
    name: 'ratings.csv',
    status: 'ready',
    kind: 'ratings',
    skippedRows: 2,
    items: [
      { imdbId: 'tt1', rating: 9, state: 'completed', kind: 'movie' },
      { imdbId: 'tt2', rating: 8, state: 'completed', kind: 'show' },
    ],
  },
  {
    id: 'w',
    name: 'watchlist.csv',
    status: 'ready',
    kind: 'watchlist',
    skippedRows: 1,
    items: [{ imdbId: 'tt3', state: 'planned', kind: 'show' }],
  },
  { id: 'x', name: 'other.csv', status: 'rejected', problem: 'wrongSource' },
];

describe('uniqueItems with Kinorium episodes', () => {
  const episodeRow = (season: number, episode: number, year: number): ImportItem => ({
    state: 'watching',
    title: 'Король Талси',
    originalTitle: 'Tulsa King',
    year,
    kind: 'show',
    episodes: [{ season, episode }],
  });

  it('gathers episode rows of one show and attaches them to its rated row', () => {
    const items = uniqueItems([
      episodeRow(1, 1, 2022),
      episodeRow(1, 8, 2023),
      {
        state: 'completed',
        rating: 8,
        title: 'Король Талси',
        originalTitle: 'Tulsa King',
        year: 2022,
        kind: 'show',
      },
    ]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ state: 'completed', rating: 8, year: 2022 });
    expect(items[0].episodes).toEqual([
      { season: 1, episode: 1 },
      { season: 1, episode: 8 },
    ]);
  });

  it('attaches episodes dated a year before the show row to that show', () => {
    const items = uniqueItems([
      episodeRow(1, 1, 2021),
      {
        state: 'completed',
        rating: 8,
        title: 'Король Талси',
        originalTitle: 'Tulsa King',
        year: 2022,
        kind: 'show',
      },
    ]);
    expect(items).toEqual([
      expect.objectContaining({ state: 'completed', episodes: [{ season: 1, episode: 1 }] }),
    ]);
  });

  it('keeps a show known only by its episodes as watching, from the earliest year', () => {
    const items = uniqueItems([
      episodeRow(1, 2, 2025),
      episodeRow(1, 1, 2024),
      episodeRow(1, 1, 2024),
    ]);
    expect(items).toEqual([
      expect.objectContaining({
        state: 'watching',
        year: 2024,
        episodes: [
          { season: 1, episode: 2 },
          { season: 1, episode: 1 },
        ],
      }),
    ]);
  });

  it('prefers the stronger state and keeps notes from either duplicate', () => {
    const base = { title: 'Ззовні', originalTitle: 'FROM', year: 2022, kind: 'show' as const };
    const items = uniqueItems([
      { ...base, state: 'watching', notes: 'Страшно' },
      { ...base, state: 'dropped' },
    ]);
    expect(items).toEqual([expect.objectContaining({ state: 'dropped', notes: 'Страшно' })]);
  });
});

describe('summarizeImport', () => {
  it('describes watched titles without a rating as titles, not ratings', () => {
    const watched: ImportFile = {
      id: 'k',
      name: 'movie_list.csv',
      status: 'ready',
      kind: 'watchlist',
      skippedRows: 0,
      items: [
        { title: 'Tulsa King', year: 2022, state: 'completed', kind: 'show' },
        { title: 'Dune', year: 2021, rating: 8, state: 'completed', kind: 'movie' },
      ],
    };
    expect(summarizeImport([watched])).toMatchObject({
      ratings: 2,
      ratedShows: 0,
      hasUntypedRatings: false,
      hasUnratedWatched: true,
    });
  });

  it('counts ratings, the watchlist, skipped rows and rated shows from ready files only', () => {
    expect(summarizeImport(FILES)).toMatchObject({
      ratings: 2,
      watchlist: 1,
      skippedRows: 3,
      ratedShows: 1,
      hasUntypedRatings: false,
    });
  });

  it('notices ratings whose type the source does not say', () => {
    const untyped: ImportFile = {
      id: 'k',
      name: 'kinobaza.csv',
      status: 'ready',
      kind: 'ratings',
      skippedRows: 0,
      items: [{ tmdbId: 1, rating: 7, state: 'completed' }],
    };
    expect(summarizeImport([untyped]).hasUntypedRatings).toBe(true);
  });
});

describe('uniqueItems', () => {
  it('keeps one entry per title, preferring a rating, then a watched entry', () => {
    expect(
      uniqueItems([
        { imdbId: 'tt1', state: 'planned' },
        { imdbId: 'tt1', state: 'completed', rating: 7 },
        { imdbId: 'tt1', state: 'completed' },
        { tmdbId: 5, state: 'planned' },
        { tmdbId: 5, state: 'completed' },
      ]),
    ).toEqual([
      { imdbId: 'tt1', state: 'completed', rating: 7 },
      { tmdbId: 5, state: 'completed' },
    ]);
  });
});

describe('filterItems', () => {
  const { items } = summarizeImport(FILES);

  it('splits ratings from the watchlist', () => {
    expect(filterItems(items, 'all')).toHaveLength(3);
    expect(filterItems(items, 'ratings').map((item) => item.imdbId)).toEqual(['tt1', 'tt2']);
    expect(filterItems(items, 'watchlist').map((item) => item.imdbId)).toEqual(['tt3']);
  });
});

describe('summarizeImport with watching, dropped and episodes', () => {
  const file: ImportFile = {
    id: 'k',
    name: 'backup_votes.csv',
    status: 'ready',
    kind: 'watchlist',
    skippedRows: 0,
    items: [
      {
        title: 'A',
        year: 2020,
        kind: 'show',
        state: 'watching',
        episodes: [
          { season: 1, episode: 1 },
          { season: 1, episode: 2 },
        ],
      },
      { title: 'B', year: 2020, kind: 'show', state: 'dropped' },
      { title: 'C', year: 2020, kind: 'movie', state: 'planned' },
      { title: 'D', year: 2020, kind: 'movie', state: 'completed', rating: 7 },
    ],
  };

  it('counts each state and the watched episodes', () => {
    expect(summarizeImport([file])).toMatchObject({
      ratings: 1,
      watchlist: 1,
      watching: 1,
      dropped: 1,
      episodes: 2,
    });
  });

  it('filters ratings to watched titles and the watchlist to planned ones', () => {
    const { items } = summarizeImport([file]);
    expect(filterItems(items, 'ratings').map((item) => item.title)).toEqual(['D']);
    expect(filterItems(items, 'watchlist').map((item) => item.title)).toEqual(['C']);
    expect(filterItems(items, 'all')).toHaveLength(4);
  });
});
