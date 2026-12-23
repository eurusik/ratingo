import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { libraryApi, type SavedItem, type UserMediaState } from '@/shared/api';
import { I18nProvider, getDictionary, interpolate } from '@/shared/i18n';
import type { LibraryActions } from '../model/library-actions';
import { LibraryMovesProvider, useLibraryMoveActions } from '../model/library-moves';
import { HistoryList } from './history-list';
import { PlanList } from './plan-list';
import { WatchingList } from './watching-list';

const auth = { user: { id: 'viewer' }, isAuthenticated: true };

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => auth }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual<object>('@/shared/api'),
  calendarApi: { getRange: jest.fn().mockResolvedValue({ days: [] }) },
  mediaImportApi: { getReviewSummary: jest.fn().mockResolvedValue({ hintDismissed: true }) },
  libraryApi: {
    getHistory: jest.fn(),
    getSaved: jest.fn(),
    getCounts: jest.fn(),
    getCaughtUp: jest.fn(),
    getPaused: jest.fn(),
    getDropped: jest.fn(),
  },
}));

const uk = getDictionary('uk');
const actions = {} as LibraryActions;

function page<T>(data: T[]) {
  return { data, meta: { hasMore: false, total: data.length } } as never;
}

function summary(title: string, type: 'movie' | 'show') {
  return { id: title, type, slug: title, title, poster: null, releaseDate: '2026-07-17' };
}

const ODYSSEY = {
  mediaItemId: 'odyssey',
  state: 'completed',
  rating: 50,
  updatedAt: '2026-11-17T18:00:00.000Z',
  mediaSummary: summary('Одіссея', 'movie'),
} as unknown as UserMediaState;

const PITT = {
  mediaItemId: 'pitt',
  state: 'watching',
  updatedAt: '2026-11-17T18:00:00.000Z',
  mediaSummary: summary('Пітт', 'show'),
} as unknown as UserMediaState;

const DUNE = {
  mediaItemId: 'dune',
  list: 'for_later',
  createdAt: '2026-11-17T18:00:00.000Z',
  mediaSummary: summary('Дюна', 'movie'),
} as unknown as SavedItem;

function RemoveDune() {
  const { track } = useLibraryMoveActions();
  return (
    <button type="button" onClick={() => track('dune', 'gone')}>
      Прибрати Дюну
    </button>
  );
}

function renderList(list: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        <LibraryMovesProvider>{list}</LibraryMovesProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function chooseType(type: 'all' | 'movie' | 'show') {
  fireEvent.click(screen.getByRole('radio', { name: uk.my.plan.filter[type] }));
}

function searchFor(query: string) {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(libraryApi.getCounts).mockResolvedValue({ completed: 1 } as never);
  jest
    .mocked(libraryApi.getHistory)
    .mockImplementation(async ({ type, q }) =>
      page(type !== 'show' && (!q || 'Одіссея'.includes(q)) ? [ODYSSEY] : []),
    );
  jest
    .mocked(libraryApi.getSaved)
    .mockImplementation(async (list, query) =>
      page(list === 'for_later' && (!query?.q || 'Дюна'.includes(query.q)) ? [DUNE] : []),
    );
});

describe('watched titles', () => {
  it('explains which shows land here when only movies have been watched', async () => {
    renderList(<HistoryList actions={actions} />);
    await screen.findByText('Одіссея');
    chooseType('show');

    expect(await screen.findByText(uk.my.history.filterEmpty.show.title)).toBeInTheDocument();
    expect(screen.getByText(uk.my.history.filterEmpty.show.text)).toBeInTheDocument();
    expect(screen.queryByText(/Нічого не знайшли/)).not.toBeInTheDocument();
  });

  it('says the filter hid the title and finds it among everything', async () => {
    renderList(<HistoryList actions={actions} />);
    await screen.findByText('Одіссея');
    chooseType('show');
    searchFor('Одіссея');

    const title = interpolate(uk.search.noResultsOfType.show, { query: 'Одіссея' });
    expect(await screen.findByText(title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uk.search.searchAll }));

    expect(document.body).not.toHaveFocus();
    expect(await screen.findByRole('link', { name: /Одіссея/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: uk.my.plan.filter.all })).toBeChecked();
  });

  it('claims nothing about a new query until its answer arrives', async () => {
    renderList(<HistoryList actions={actions} />);
    await screen.findByText('Одіссея');
    searchFor('щщщ');
    await screen.findByText(interpolate(uk.my.search.noMatches, { query: 'щщщ' }));

    let answer: (value: never) => void = () => undefined;
    jest.mocked(libraryApi.getHistory).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    searchFor('Одіссея');
    await waitFor(() =>
      expect(libraryApi.getHistory).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'Одіссея' }),
      ),
    );
    expect(screen.queryByText(/Нічого не знайшли/)).not.toBeInTheDocument();

    await act(async () => answer(page([ODYSSEY])));
    expect(await screen.findByRole('link', { name: /Одіссея/ })).toBeInTheDocument();
  });
});

describe('titles to watch', () => {
  it('explains how a show gets here when only movies are saved', async () => {
    renderList(<PlanList actions={actions} />);
    await screen.findByText('Дюна');
    chooseType('show');

    expect(screen.getByText(uk.my.plan.filterEmpty.show.title)).toBeInTheDocument();
  });

  it('offers every type only when the filter really hides a match', async () => {
    renderList(<PlanList actions={actions} />);
    await screen.findByText('Дюна');
    chooseType('show');
    searchFor('щщщ');
    await screen.findByText(interpolate(uk.my.search.noMatches, { query: 'щщщ' }));
    expect(screen.queryByRole('button', { name: uk.search.searchAll })).not.toBeInTheDocument();

    searchFor('Дюна');
    fireEvent.click(await screen.findByRole('button', { name: uk.search.searchAll }));
    expect(screen.getByRole('link', { name: /Дюна/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: uk.my.lists.plan })).toHaveFocus();
  });

  it('shows the empty list as soon as the last title is removed', async () => {
    renderList(
      <>
        <RemoveDune />
        <PlanList actions={actions} />
      </>,
    );
    await screen.findByText('Дюна');
    fireEvent.click(screen.getByRole('button', { name: 'Прибрати Дюну' }));

    expect(screen.getByText(uk.my.plan.empty.title)).toBeInTheDocument();
  });
});

describe('titles being watched', () => {
  it('claims nothing about a new query until its answer arrives', async () => {
    const empty = async () => page([]);
    jest.mocked(libraryApi.getCaughtUp).mockImplementation(empty);
    jest.mocked(libraryApi.getPaused).mockImplementation(empty);
    jest.mocked(libraryApi.getDropped).mockImplementation(empty);
    jest.mocked(libraryApi.getHistory).mockImplementation(async ({ q }) => page(q ? [] : [PITT]));
    renderList(<WatchingList actions={actions} />);
    await screen.findByText('Пітт');
    searchFor('щщщ');
    await screen.findByText(interpolate(uk.my.search.noMatches, { query: 'щщщ' }));

    jest.mocked(libraryApi.getHistory).mockReturnValue(new Promise(() => undefined));
    searchFor('Пітт');
    await waitFor(() =>
      expect(libraryApi.getHistory).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'Пітт' }),
      ),
    );

    expect(screen.queryByText(/Нічого не знайшли/)).not.toBeInTheDocument();
  });
});
