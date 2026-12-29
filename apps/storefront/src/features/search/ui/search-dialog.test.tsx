import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Button } from '@heroui/react';
import { catalogApi, type SearchItem, type TrendingShow } from '@/shared/api';
import { I18nProvider, getDictionary, interpolate } from '@/shared/i18n';
import { openSearch, openSearchFor, setSearchOpen } from '../model/search-dialog-state';
import { clearRecentTitles, rememberTitle } from '../model/recent-titles';
import { SearchDialog } from './search-dialog';

const push = jest.fn();

jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

jest.mock('@/shared/api', () => ({
  catalogApi: {
    search: jest.fn(),
    importMedia: jest.fn(),
    getImportStatus: jest.fn(),
    getTrendingMovies: jest.fn(),
    getTrendingShows: jest.fn(),
  },
}));

const uk = getDictionary('uk');

const LOCAL_DUNE: SearchItem = {
  source: 'local',
  type: 'movie',
  slug: 'dune-2021',
  mediaItemId: 'media-1',
  tmdbId: 438631,
  title: 'Дюна',
  year: 2021,
  rating: 8,
  isImported: true,
};

const PROPHECY: SearchItem = {
  source: 'local',
  type: 'show',
  slug: 'dune-prophecy',
  tmdbId: 90228,
  title: 'Дюна: Пророцтво',
  year: 2024,
  rating: 6.9,
  isImported: true,
};

const TMDB_DUNE: SearchItem = {
  source: 'tmdb',
  type: 'movie',
  tmdbId: 841,
  title: 'Дюна',
  year: 1984,
  rating: 6.3,
  isImported: false,
};

const TRENDING_SHOW = {
  mediaItemId: 'andor-id',
  slug: 'andor',
  title: 'Андор',
  releaseDate: '2022-09-21',
  poster: null,
  stats: { ratingoScore: 86 },
} as unknown as TrendingShow;

function renderSearch(
  renderActions?: Parameters<typeof SearchDialog>[0]['renderActions'],
  open: () => void = openSearch,
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        <SearchDialog renderActions={renderActions} />
      </I18nProvider>
    </QueryClientProvider>,
  );
  act(() => open());
}

async function typeQuery(query: string) {
  const field = await screen.findByRole('searchbox', { name: uk.search.title });
  fireEvent.change(field, { target: { value: query } });
}

describe('SearchDialog', () => {
  let afterEachCleanup: () => void = () => undefined;

  beforeEach(() => {
    act(() => clearRecentTitles());
    jest.mocked(catalogApi.getTrendingMovies).mockResolvedValue([]);
    jest.mocked(catalogApi.getTrendingShows).mockResolvedValue([]);
    jest.mocked(catalogApi.search).mockResolvedValue({
      query: 'дюна',
      searchedAs: null,
      results: [LOCAL_DUNE, TMDB_DUNE, PROPHECY],
      local: [LOCAL_DUNE, PROPHECY],
      tmdb: [TMDB_DUNE],
    });
  });

  afterEach(() => {
    afterEachCleanup();
    afterEachCleanup = () => undefined;
    act(() => setSearchOpen(false));
    jest.clearAllMocks();
  });

  it('shows recently opened titles from this device and lets you remove one', async () => {
    rememberTitle({
      key: 'x',
      isInCatalog: true,
      type: 'show',
      slug: 'andor',
      title: 'Андор',
      year: 2025,
    });
    renderSearch();

    const list = await screen.findByRole('grid', { name: uk.search.title });
    expect(within(list).getByRole('row', { name: /Андор/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Прибрати «Андор» з нещодавніх' }));
    await waitFor(() =>
      expect(within(list).queryByRole('row', { name: /Андор/ })).not.toBeInTheDocument(),
    );
    expect(push).not.toHaveBeenCalled();
  });

  it('finds titles with a rating verdict, an actions slot and a type filter', async () => {
    renderSearch((title) => <Button>{`Зберегти ${title.title}`}</Button>);
    await typeQuery('дюна');

    const results = await screen.findByRole('grid', { name: uk.search.results });
    const dune = await within(results).findByRole('row', { name: /^Дюна, Фільм · 2021/ });
    expect(dune).toHaveAccessibleName('Дюна, Фільм · 2021, Оцінка 8,0: Варто');
    fireEvent.click(within(dune).getByRole('button', { name: 'Зберегти Дюна' }));
    expect(push).not.toHaveBeenCalled();
    expect(within(results).queryByRole('button', { name: /Додати/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: uk.search.filters.show }));
    await waitFor(() =>
      expect(within(results).queryByRole('row', { name: /2021/ })).not.toBeInTheDocument(),
    );
    expect(within(results).getByRole('row', { name: /Пророцтво/ })).toBeInTheDocument();
  });

  it('offers every type when the filter hides the only matches', async () => {
    jest.mocked(catalogApi.search).mockResolvedValue({
      query: 'дюна',
      searchedAs: null,
      results: [LOCAL_DUNE],
      local: [LOCAL_DUNE],
      tmdb: [],
    });
    renderSearch();
    await typeQuery('дюна');
    await screen.findByRole('row', { name: /^Дюна, Фільм · 2021/ });
    fireEvent.click(screen.getByRole('radio', { name: uk.search.filters.show }));

    const message = interpolate(uk.search.noResultsOfType.show, { query: 'дюна' });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(message));
    fireEvent.click(screen.getByRole('button', { name: uk.search.searchAll }));

    expect(await screen.findByRole('row', { name: /^Дюна, Фільм · 2021/ })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: uk.search.title })).toHaveFocus();
  });

  it('shows one ranked list and marks a title that is not in the catalog yet', async () => {
    renderSearch((title) => <Button>{`Зберегти ${title.title}`}</Button>);
    await typeQuery('дюна');

    const results = await screen.findByRole('grid', { name: uk.search.results });
    await within(results).findByRole('row', { name: /^Дюна, Фільм · 2021/ });
    const rows = within(results).getAllByRole('row');

    expect(rows.map((row) => row.getAttribute('aria-label') ?? row.textContent)).toHaveLength(3);
    expect(rows[1]).toHaveAccessibleName(`Дюна, Фільм · 1984, ${uk.search.notInCatalog}`);
    expect(within(rows[1]).queryByRole('button', { name: /Зберегти/ })).not.toBeInTheDocument();
    expect(within(results).queryByRole('rowheader')).not.toBeInTheDocument();
  });

  it('says which text the results were found by when the query was retyped', async () => {
    jest.mocked(catalogApi.search).mockResolvedValue({
      query: 'Lf.yf',
      searchedAs: 'дюна',
      results: [LOCAL_DUNE],
      local: [LOCAL_DUNE],
      tmdb: [],
    });
    renderSearch();
    await typeQuery('Lf.yf');

    const hint = interpolate(uk.search.searchedAs, { query: 'дюна' });
    expect(await screen.findByText(hint)).not.toHaveClass('invisible');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(hint));
  });

  it('says nothing about retyping when the results match the typed text', async () => {
    renderSearch();
    await typeQuery('дюна');

    await screen.findByRole('row', { name: /^Дюна, Фільм · 2021/ });
    expect(screen.queryByText(/Показано результати для/)).not.toBeInTheDocument();
    expect(screen.getByRole('status')).not.toHaveTextContent(/Показано результати для/);
  });

  it('hides the retyping hint while the next query loads and when the filter leaves nothing', async () => {
    jest.mocked(catalogApi.search).mockResolvedValue({
      query: 'Lf.yf',
      searchedAs: 'дюна',
      results: [LOCAL_DUNE],
      local: [LOCAL_DUNE],
      tmdb: [],
    });
    renderSearch();
    await typeQuery('Lf.yf');
    const hint = await screen.findByText(interpolate(uk.search.searchedAs, { query: 'дюна' }));

    fireEvent.click(screen.getByRole('radio', { name: uk.search.filters.show }));
    await waitFor(() => expect(hint).toHaveClass('invisible'));
    fireEvent.click(screen.getByRole('radio', { name: uk.search.filters.all }));
    await waitFor(() => expect(hint).not.toHaveClass('invisible'));

    jest.mocked(catalogApi.search).mockReturnValue(new Promise(() => {}));
    await typeQuery('Lf.yf ');
    await typeQuery('Lf.yfx');
    await waitFor(() => expect(hint).toHaveClass('invisible'));
  });

  it('opens prefilled with a query and starts searching for it', async () => {
    renderSearch(undefined, () => openSearchFor('дюна'));

    expect(await screen.findByRole('searchbox', { name: uk.search.title })).toHaveValue('дюна');
    const results = await screen.findByRole('grid', { name: uk.search.results });
    expect(await within(results).findByRole('row', { name: /^Дюна, Фільм · 2021/ })).toBeVisible();
  });

  it('forgets the prefilled query once the search closes', async () => {
    renderSearch(undefined, () => openSearchFor('дюна'));
    await screen.findByRole('searchbox', { name: uk.search.title });
    act(() => setSearchOpen(false));
    await waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument());

    act(() => openSearch());
    expect(await screen.findByRole('searchbox', { name: uk.search.title })).toHaveValue('');
  });

  it('opens a catalog title and remembers it', async () => {
    renderSearch();
    await typeQuery('дюна');

    fireEvent.click(await screen.findByRole('row', { name: /^Дюна, Фільм · 2021/ }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/movies/dune-2021'));
    expect(window.localStorage.getItem('ratingo:recent-titles:v1')).toContain('dune-2021');
  });

  it('reports which result was opened and where it stood', async () => {
    const gtag = jest.fn();
    window.gtag = gtag;
    afterEachCleanup = () => delete window.gtag;
    renderSearch();
    await typeQuery('дюна');

    fireEvent.click(await screen.findByRole('row', { name: /Пророцтво/ }));

    expect(gtag).toHaveBeenCalledWith('event', 'open_title', {
      origin: 'search',
      media_type: 'show',
      in_catalog: 'true',
      position: 3,
      list: 'results',
    });
  });

  it('skips the section header when moving down from an empty field', async () => {
    jest.mocked(catalogApi.getTrendingShows).mockResolvedValue([TRENDING_SHOW]);
    renderSearch();
    const firstRow = await screen.findByRole('row', { name: /Андор/ });

    fireEvent.keyDown(screen.getByRole('searchbox', { name: uk.search.title }), {
      key: 'ArrowDown',
    });

    expect(firstRow).toHaveFocus();
  });

  it('opens the first result with Enter from the field', async () => {
    renderSearch();
    await typeQuery('дюна');
    await screen.findByRole('row', { name: /^Дюна, Фільм · 2021/ });

    fireEvent.keyDown(screen.getByRole('searchbox', { name: uk.search.title }), { key: 'Enter' });

    await waitFor(() => expect(push).toHaveBeenCalledWith('/movies/dune-2021'));
  });

  it('does not open a stale result when Enter comes before the new results', async () => {
    renderSearch();
    await typeQuery('дюна');
    await screen.findByRole('row', { name: /^Дюна, Фільм · 2021/ });

    await typeQuery('андор');
    fireEvent.keyDown(screen.getByRole('searchbox', { name: uk.search.title }), { key: 'Enter' });

    expect(push).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('ratingo:recent-titles:v1')).toBe('[]');
  });

  it('moves between the field and the results with the arrow keys', async () => {
    renderSearch();
    await typeQuery('дюна');
    const firstRow = await screen.findByRole('row', { name: /^Дюна, Фільм · 2021/ });
    const field = screen.getByRole('searchbox', { name: uk.search.title });

    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(firstRow).toHaveFocus();

    fireEvent.keyDown(firstRow, { key: 'ArrowUp' });
    expect(field).toHaveFocus();

    fireEvent.keyDown(field, { key: 'ArrowDown' });
    fireEvent.keyDown(firstRow, { key: 'Enter' });
    fireEvent.keyUp(firstRow, { key: 'Enter' });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/movies/dune-2021'));
  });

  it('imports a TMDB title on tap and opens it when the page is ready', async () => {
    jest
      .mocked(catalogApi.importMedia)
      .mockResolvedValue({ status: 'exists', type: 'movie', tmdbId: 841, slug: 'dune-1984' });
    renderSearch();
    await typeQuery('дюна');

    fireEvent.click(
      await screen.findByRole('row', { name: `Дюна, Фільм · 1984, ${uk.search.notInCatalog}` }),
    );

    await waitFor(() => expect(push).toHaveBeenCalledWith('/movies/dune-1984'));
    expect(catalogApi.importMedia).toHaveBeenCalledWith('movie', 841);
  });

  it('retries a failed import without reporting the open again', async () => {
    const gtag = jest.fn();
    window.gtag = gtag;
    afterEachCleanup = () => delete window.gtag;
    jest
      .mocked(catalogApi.importMedia)
      .mockRejectedValueOnce(new Error('import failed'))
      .mockReturnValueOnce(new Promise(() => {}));
    renderSearch();
    await typeQuery('дюна');

    fireEvent.click(
      await screen.findByRole('row', { name: `Дюна, Фільм · 1984, ${uk.search.notInCatalog}` }),
    );
    fireEvent.click(await screen.findByRole('button', { name: uk.common.retry }));

    await waitFor(() => expect(catalogApi.importMedia).toHaveBeenCalledTimes(2));
    const opens = gtag.mock.calls.filter(([, name]) => name === 'open_title');
    expect(opens).toHaveLength(1);
    expect(opens[0][2]).toMatchObject({ position: 2, list: 'results', in_catalog: 'false' });
  });

  it('shows the preparing screen while an import runs', async () => {
    jest.mocked(catalogApi.importMedia).mockReturnValue(new Promise(() => {}));
    renderSearch();
    await typeQuery('дюна');

    fireEvent.click(
      await screen.findByRole('row', { name: `Дюна, Фільм · 1984, ${uk.search.notInCatalog}` }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent(uk.titleImport.preparing);
  });
});
