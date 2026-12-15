import { readCsvTable } from '@/pages/settings/lib/import/csv-table';
import { inspectCsv } from './import-file';
import { SOURCE_FORMATS } from './import-sources';

const KINOBAZA_RATINGS = `kinobazaua_id,imdb_id,themoviedb_id,my_rating,name_uk,name_en,year,created_at
1,tt1234567,550,8,Бійцівський клуб,Fight Club,1999,2023-01-01
2,tt7654321,101,6,Початок,Inception,2010,2023-01-02
3,,27205,7,,Inception 2,2025,2023-01-03
4,,,5,Без ідентифікатора,,2020,2023-01-04`;

const KINOBAZA_WATCHLIST = `kinobazaua_id,imdb_id,themoviedb_id,name_uk,name_en,year,created_at
1,tt1111111,1001,Список 1,List Item 1,2022,2023-01-01
2,tt2222222,,Список 2,List Item 2,2021,2023-01-02
3,,,Без ідентифікатора,,2020,2023-01-03`;

const IMDB_HEADER =
  'Position,Const,Created,Modified,Description,Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors,Your Rating,Date Rated';

const IMDB_RATINGS = `${IMDB_HEADER}
1,tt0111161,2023-01-01,2023-01-01,,The Shawshank Redemption,url,Movie,9.3,142,1994,"Drama",2800000,1994-10-14,Frank Darabont,10,2023-01-15
2,tt0903747,2023-01-02,2023-01-02,,Breaking Bad,url,TV Series,9.5,49,2008,"Crime, Drama",2100000,2008-01-20,,9,2023-02-20
3,,2023-01-03,2023-01-03,,No ID Movie,url,Movie,5.0,90,2020,"Drama",1000,2020-01-01,,7,2023-03-01`;

const IMDB_WATCHLIST = `${IMDB_HEADER}
1,tt0468569,2023-06-01,2023-06-01,,The Dark Knight,url,Movie,9.0,152,2008,"Action, Crime, Drama",2700000,2008-07-18,Christopher Nolan,,
2,tt1375666,2023-06-02,2023-06-02,,Inception,url,Movie,8.8,148,2010,"Action, Sci-Fi",2400000,2010-07-16,Christopher Nolan,,`;

const TMDB_HEADER =
  'TMDb ID,IMDb ID,Type,Name,Release Date,Season Number,Episode Number,Rating,Your Rating,Date Rated';

const TMDB_RATINGS = `${TMDB_HEADER}
550,tt0137523,movie,Fight Club,1999-10-15,,,,8.5,2024-01-15
1399,tt0944947,tv,Game of Thrones,2011-04-17,,,8.4,9.0,2024-01-20
680,,movie,Pulp Fiction,1994-10-14,,,8.9,7.5,2024-02-01
0,,movie,No IDs,2020-01-01,,,5.0,8.0,2024-01-01`;

const TMDB_WATCHLIST = `${TMDB_HEADER}
120,tt0120737,movie,The Fellowship of the Ring,2001-12-18,,,8.9,,2024-03-01`;

const UNRELATED = `id,title,rating
1,Movie,5`;

const detect = (source: keyof typeof SOURCE_FORMATS, text: string) =>
  SOURCE_FORMATS[source].detect(readCsvTable(text));

describe('Kinobaza files', () => {
  it('detects ratings by the my_rating column and watchlists without it', () => {
    expect(detect('kinobaza', KINOBAZA_RATINGS)).toBe('ratings');
    expect(detect('kinobaza', `\uFEFF${KINOBAZA_WATCHLIST}`)).toBe('watchlist');
    expect(detect('kinobaza', UNRELATED)).toBeUndefined();
  });

  it('reads ratings, preferring the English title and skipping rows without ids', () => {
    expect(inspectCsv(KINOBAZA_RATINGS, 'kinobaza')).toEqual({
      kind: 'ratings',
      skippedRows: 1,
      items: [
        {
          imdbId: 'tt1234567',
          tmdbId: 550,
          rating: 8,
          title: 'Fight Club',
          year: 1999,
          state: 'completed',
        },
        {
          imdbId: 'tt7654321',
          tmdbId: 101,
          rating: 6,
          title: 'Inception',
          year: 2010,
          state: 'completed',
        },
        {
          imdbId: undefined,
          tmdbId: 27205,
          rating: 7,
          title: 'Inception 2',
          year: 2025,
          state: 'completed',
        },
      ],
    });
  });

  it('reads the watchlist as planned titles without ratings', () => {
    const verdict = inspectCsv(KINOBAZA_WATCHLIST, 'kinobaza');
    expect(verdict).toMatchObject({ kind: 'watchlist', skippedRows: 1 });
    expect(
      'items' in verdict &&
        verdict.items.every((item) => item.state === 'planned' && item.rating === undefined),
    ).toBe(true);
  });

  it('treats a zero id as missing and falls back to the Ukrainian title', () => {
    const csv = `kinobazaua_id,imdb_id,themoviedb_id,my_rating,name_uk,name_en,year
1,0,0,5,Нуль,,2023
2,tt0000001,100,7,Назва Українська,,2020`;
    expect(inspectCsv(csv, 'kinobaza')).toMatchObject({
      skippedRows: 1,
      items: [{ imdbId: 'tt0000001', title: 'Назва Українська' }],
    });
  });
});

describe('IMDb files', () => {
  it('tells ratings from a watchlist by the first row and rejects other sources', () => {
    expect(detect('imdb', IMDB_RATINGS)).toBe('ratings');
    expect(detect('imdb', IMDB_WATCHLIST)).toBe('watchlist');
    expect(detect('imdb', KINOBAZA_RATINGS)).toBeUndefined();
    expect(detect('imdb', TMDB_RATINGS)).toBeUndefined();
    expect(detect('imdb', IMDB_HEADER)).toBeUndefined();
  });

  it('reads ratings with the title type and skips rows without Const', () => {
    expect(inspectCsv(IMDB_RATINGS, 'imdb')).toEqual({
      kind: 'ratings',
      skippedRows: 1,
      items: [
        {
          imdbId: 'tt0111161',
          rating: 10,
          title: 'The Shawshank Redemption',
          year: 1994,
          kind: 'movie',
          state: 'completed',
        },
        {
          imdbId: 'tt0903747',
          rating: 9,
          title: 'Breaking Bad',
          year: 2008,
          kind: 'show',
          state: 'completed',
        },
      ],
    });
  });

  it('keeps a watchlist a watchlist when some of its titles are rated', () => {
    const csv = `${IMDB_HEADER}
1,tt0468569,,,,The Dark Knight,url,Movie,9.0,152,2008,Action,1,2008-07-18,,9,2023-06-01
2,tt1375666,,,,Inception,url,Movie,8.8,148,2010,Action,1,2010-07-16,,,`;
    expect(detect('imdb', csv)).toBe('watchlist');
  });

  it('leaves a non-numeric rating out', () => {
    const csv = `${IMDB_HEADER}\n1,tt0111161,,,,Shawshank,url,Movie,9.3,142,1994,Drama,1,1994-10-14,,abc,`;
    expect(detect('imdb', csv)).toBe('ratings');
    expect(inspectCsv(csv, 'imdb')).toMatchObject({ items: [{ rating: undefined }] });
  });

  it('reads Windows line endings', () => {
    expect(detect('imdb', IMDB_RATINGS.replaceAll('\n', '\r\n'))).toBe('ratings');
  });
});

describe('IMDb ratings export with title-type rows', () => {
  const RATINGS = `Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors
tt0903747,9,2024-01-02,Breaking Bad,Breaking Bad,url,TV Series,9.5,49,2008,"Crime, Drama",2100000,2008-01-20,
tt0959621,10,2024-01-03,Pilot,Pilot,url,TV Episode,9.0,58,2008,"Crime, Drama",50000,2008-01-20,Vince Gilligan
tt2140553,8,2024-01-04,The Last of Us,The Last of Us,url,Video Game,9.2,,2013,Action,90000,2013-06-14,
tt0111161,10,2024-01-05,The Shawshank Redemption,The Shawshank Redemption,url,Movie,9.3,142,1994,Drama,2800000,1994-10-14,Frank Darabont`;

  it('reads the current column layout and skips episodes and games', () => {
    expect(inspectCsv(RATINGS, 'imdb')).toMatchObject({
      kind: 'ratings',
      skippedRows: 2,
      items: [
        { imdbId: 'tt0903747', rating: 9, kind: 'show' },
        { imdbId: 'tt0111161', rating: 10, kind: 'movie' },
      ],
    });
  });
});

describe('TMDB ratings with season and episode rows', () => {
  it('imports whole titles only', () => {
    const csv = `${TMDB_HEADER}
1399,tt0944947,tv,Game of Thrones,2011-04-17,,,8.4,9.0,2024-01-20
1399,,tv,Game of Thrones,2011-04-17,3,,8.4,10.0,2024-01-21
1399,,tv,Game of Thrones,2011-04-17,3,9,8.4,10.0,2024-01-22`;
    expect(inspectCsv(csv, 'tmdb')).toMatchObject({
      skippedRows: 2,
      items: [{ tmdbId: 1399, rating: 9, kind: 'show' }],
    });
  });
});

describe('TMDB files', () => {
  it('tells ratings from a watchlist and rejects other sources', () => {
    expect(detect('tmdb', TMDB_RATINGS)).toBe('ratings');
    expect(detect('tmdb', `\uFEFF${TMDB_WATCHLIST}`)).toBe('watchlist');
    expect(detect('tmdb', IMDB_RATINGS)).toBeUndefined();
    expect(detect('tmdb', KINOBAZA_RATINGS)).toBeUndefined();
    expect(detect('tmdb', TMDB_HEADER)).toBeUndefined();
  });

  it('reads decimal ratings, the media type and the release year', () => {
    expect(inspectCsv(TMDB_RATINGS, 'tmdb')).toEqual({
      kind: 'ratings',
      skippedRows: 1,
      items: [
        {
          imdbId: 'tt0137523',
          tmdbId: 550,
          rating: 8.5,
          title: 'Fight Club',
          year: 1999,
          kind: 'movie',
          state: 'completed',
        },
        {
          imdbId: 'tt0944947',
          tmdbId: 1399,
          rating: 9,
          title: 'Game of Thrones',
          year: 2011,
          kind: 'show',
          state: 'completed',
        },
        {
          imdbId: undefined,
          tmdbId: 680,
          rating: 7.5,
          title: 'Pulp Fiction',
          year: 1994,
          kind: 'movie',
          state: 'completed',
        },
      ],
    });
  });

  it('keeps the 0.5 minimum and drops ratings outside 0.5–10', () => {
    const csv = `${TMDB_HEADER}\n1,,movie,Low,2020-01-01,,,,0.5,\n2,,movie,Zero,2020-01-01,,,,0,`;
    expect(inspectCsv(csv, 'tmdb')).toMatchObject({
      items: [{ rating: 0.5 }, { rating: undefined }],
    });
  });
});

describe('inspectCsv problems', () => {
  it('flags a file from another source', () => {
    expect(inspectCsv(IMDB_RATINGS, 'kinobaza')).toEqual({ problem: 'wrongSource' });
  });

  it('flags a file where no row has an id', () => {
    const csv = 'kinobazaua_id,imdb_id,themoviedb_id,name_en\n1,,,Nothing';
    expect(inspectCsv(csv, 'kinobaza')).toEqual({ problem: 'empty' });
  });
});

const tsv = (rows: string[][]) =>
  rows.map((row) => row.map((cell) => `"${cell}"`).join('\t')).join('\r\n');

const KINORIUM_VOTES = tsv([
  ['My rating', 'backup_id', 'Date', 'Title', 'Original Title', 'Type', 'Year', 'Genres'],
  [
    '',
    '1',
    '2026-12-01',
    'Король Талси (S01E01 - Їдь на захід)',
    'Tulsa King (S01E01 - Go West)',
    'Епiзод',
    '2022',
    'кримінал',
  ],
  ['8', '2', '2026-12-01', 'Король Талси', 'Tulsa King', 'Серіал', '2022', 'кримінал'],
  ['6', '3', '2026-12-01', 'Голодні ігри', 'The Hunger Games', 'Фільм', '2012', 'фантастика'],
  ['7', '4', '2026-12-01', 'Тіні забутих предків', '', 'Фільм', '1965', 'драма'],
]);

const KINORIUM_LISTS = tsv([
  [
    'ListTitle',
    'My rating',
    'backup_id',
    'Date',
    'Title',
    'Original Title',
    'Type',
    'Year',
    'Status',
  ],
  [
    'Улюблені фільми',
    '8',
    '1',
    '2026-12-01',
    'Голодні ігри',
    'The Hunger Games',
    'Фільм',
    '2012',
    'Переглянуто',
  ],
  ['Буду дивитись', '', '2', '2026-12-01', 'Дюна', 'Dune', 'Фільм', '2021', 'Буду дивитись'],
  ['Кинуті', '', '3', '2026-12-01', 'Щось', 'Something', 'Серіал', '2020', 'Кинуто'],
  ['Не буду', '', '4', '2026-12-01', 'Інше', 'Other', 'Фільм', '2019', 'Не буду дивитись'],
]);

const KINORIUM_PEOPLE = tsv([
  ['ListTitle', 'Date', 'Name', 'Original Name', 'Note'],
  ['Актори', '2026-12-01', 'Сільвестр Сталлоне', 'Sylvester Stallone', ''],
]);

describe('Kinorium files', () => {
  it('detects the tab-separated votes and list files and rejects the people list', () => {
    expect(detect('kinorium', KINORIUM_VOTES)).toBe('ratings');
    expect(detect('kinorium', `\uFEFF${KINORIUM_LISTS}`)).toBe('watchlist');
    expect(detect('kinorium', KINORIUM_PEOPLE)).toBeUndefined();
    expect(inspectCsv(KINORIUM_PEOPLE, 'kinorium')).toEqual({ problem: 'notTitles' });
    expect(inspectCsv(KINORIUM_PEOPLE, 'imdb')).toEqual({ problem: 'wrongSource' });
  });

  it('reads rated titles and turns episode rows into watched episodes of the show', () => {
    expect(inspectCsv(KINORIUM_VOTES, 'kinorium')).toMatchObject({
      kind: 'ratings',
      skippedRows: 0,
      items: [
        {
          state: 'watching',
          title: 'Король Талси',
          originalTitle: 'Tulsa King',
          year: 2022,
          kind: 'show',
          episodes: [{ season: 1, episode: 1 }],
        },
        {
          rating: 8,
          state: 'completed',
          title: 'Король Талси',
          originalTitle: 'Tulsa King',
          year: 2022,
          kind: 'show',
        },
        { rating: 6, state: 'completed', originalTitle: 'The Hunger Games', kind: 'movie' },
        { rating: 7, state: 'completed', title: 'Тіні забутих предків', year: 1965 },
      ],
    });
  });

  it('takes watched, planned, watching and dropped from the status and skips "won\'t watch"', () => {
    expect(inspectCsv(KINORIUM_LISTS, 'kinorium')).toMatchObject({
      kind: 'watchlist',
      skippedRows: 1,
      items: [
        { originalTitle: 'The Hunger Games', state: 'completed', rating: 8 },
        { originalTitle: 'Dune', state: 'planned', rating: undefined, kind: 'movie', year: 2021 },
        { originalTitle: 'Something', state: 'dropped', kind: 'show' },
      ],
    });
  });

  it('keeps the comment of a title as its notes', () => {
    const comments = tsv([
      ['My rating', 'Date', 'Title', 'Original Title', 'Type', 'Year', 'Status', 'Comment'],
      ['8', '2026-12-01', 'Дюна', 'Dune', 'Фільм', '2021', 'Переглянуто', 'Фільм мені сподобався'],
      ['', '2026-12-01', 'Ззовні', 'FROM', 'Серіал', '2022', 'Дивлюсь', ''],
    ]);
    expect(inspectCsv(comments, 'kinorium')).toMatchObject({
      items: [
        { originalTitle: 'Dune', state: 'completed', notes: 'Фільм мені сподобався' },
        { originalTitle: 'FROM', state: 'watching', notes: undefined },
      ],
    });
  });

  it('keeps the watch time of each episode row as an ISO instant', () => {
    const episodes = tsv([
      ['My rating', 'backup_id', 'Date', 'Title', 'Original Title', 'Type', 'Year'],
      [
        '',
        '1',
        '2026-01-20 22:49:18',
        'Фолаут (S01E01 - Кінець)',
        'Fallout (S01E01 - The End)',
        'Епізод',
        '2024',
      ],
      [
        '',
        '2',
        'вчора',
        'Фолаут (S01E02 - Ціль)',
        'Fallout (S01E02 - The Target)',
        'Епізод',
        '2024',
      ],
    ]);
    const verdict = inspectCsv(episodes, 'kinorium');
    const watchTimes = 'items' in verdict ? verdict.items.map((item) => item.episodes) : [];
    expect(watchTimes).toEqual([
      [{ season: 1, episode: 1, watchedAt: new Date(2026, 0, 20, 22, 49, 18).toISOString() }],
      [{ season: 1, episode: 2, watchedAt: undefined }],
    ]);
  });

  it('reads the season and episode from either title and skips unparseable episode rows', () => {
    const episodes = tsv([
      ['My rating', 'backup_id', 'Date', 'Title', 'Original Title', 'Type', 'Year'],
      ['', '1', '2026-12-01', 'Фолаут (S01E02 - Ціль)', '', 'Епізод', '2024'],
      ['', '2', '2026-12-01', 'Фолаут (спецвипуск)', 'Fallout (Special)', 'Епізод', '2024'],
    ]);
    expect(inspectCsv(episodes, 'kinorium')).toMatchObject({
      skippedRows: 1,
      items: [
        {
          title: 'Фолаут',
          state: 'watching',
          year: 2024,
          yearSource: 'episode',
          episodes: [{ season: 1, episode: 2 }],
        },
      ],
    });
  });

  it('reads episode numbers when the episode name itself has brackets', () => {
    const rows = tsv([
      ['My rating', 'backup_id', 'Date', 'Title', 'Original Title', 'Type', 'Year'],
      [
        '',
        '1',
        '2026-12-01',
        'Шоу (S01E02 - Кінець (ні))',
        'Show (S01E02 - The (Not) End)',
        'Эпизод',
        '2022',
      ],
      [
        '',
        '2',
        '2026-12-01',
        'Агенти (Марвел) (S1E1)',
        "Agents (Marvel's) (S1E1)",
        'Episode',
        '2013',
      ],
    ]);
    expect(inspectCsv(rows, 'kinorium')).toMatchObject({
      skippedRows: 0,
      items: [
        { originalTitle: 'Show', episodes: [{ season: 1, episode: 2 }] },
        { originalTitle: "Agents (Marvel's)", episodes: [{ season: 1, episode: 1 }] },
      ],
    });
  });
});
