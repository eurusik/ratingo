import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { libraryApi, type ViewingHistoryItem } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { LibraryActions } from '../model/library-actions';
import { LibraryMovesProvider } from '../model/library-moves';
import { HistoryList } from './history-list';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: { getViewingHistory: jest.fn(), getCounts: jest.fn() },
}));
jest.mock('../model/import-review-hint-queries', () => ({
  useImportReviewSummary: () => ({ data: undefined, isLoading: false }),
}));
jest.mock('./stats-card', () => ({ StatsCard: () => null }));
jest.mock('./import-review-hint', () => ({ ImportReviewHint: () => null }));

function viewing(type: 'movie' | 'show', number: number, day: string): ViewingHistoryItem {
  return {
    viewing: {
      id: `viewing-${number}`,
      number,
      watchedAt: `2026-11-${day}T18:00:00.000Z`,
      dateKnown: true,
    },
    mediaItemId: 'title-id',
    state: 'completed',
    rating: 80,
    mediaSummary: { id: 'title-id', type, title: 'Андор', slug: 'andor', poster: null },
  };
}

async function renderHistory(items: ViewingHistoryItem[]) {
  const actions = { removeViewing: jest.fn(), removeFromLibrary: jest.fn() };
  jest.mocked(libraryApi.getCounts).mockResolvedValue({ completed: 1 } as never);
  jest.mocked(libraryApi.getViewingHistory).mockResolvedValue({
    data: items,
    meta: { count: items.length, total: items.length, limit: 50, offset: 0, hasMore: false },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <LibraryMovesProvider>
          <HistoryList actions={actions as Partial<LibraryActions> as LibraryActions} />
        </LibraryMovesProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  await screen.findAllByText('Андор');
  return actions;
}

async function chooseFromMenu(row: number, item: string) {
  const rows = screen
    .getAllByRole('listitem')
    .filter((entry) => within(entry).queryByText('Андор'));
  fireEvent.click(within(rows[row]).getAllByRole('button', { name: 'Ще дії: Андор' })[0]);
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
}

describe('HistoryList', () => {
  afterEach(() => jest.clearAllMocks());

  it('has a row for every viewing of a show and names the repeated one', async () => {
    await renderHistory([viewing('show', 2, '20'), viewing('show', 1, '02')]);

    expect(screen.getAllByText('Андор')).toHaveLength(2);
    expect(screen.getByText('2-й перегляд')).toBeInTheDocument();
  });

  it('deletes only the repeated viewing of a show', async () => {
    const actions = await renderHistory([viewing('show', 2, '20'), viewing('show', 1, '02')]);

    await chooseFromMenu(0, 'Видалити перегляд');

    await waitFor(() =>
      expect(actions.removeViewing).toHaveBeenCalledWith(
        expect.objectContaining({ viewingId: 'viewing-2' }),
      ),
    );
    expect(actions.removeFromLibrary).not.toHaveBeenCalled();
  });

  it.each([
    ['the first viewing of a show', 'show', 'Прибрати з бібліотеки', 'removeFromLibrary'],
    ['the first viewing of a movie', 'movie', 'Видалити перегляд', 'removeViewing'],
  ] as const)('keeps to its own way of deleting %s', async (_case, type, item, action) => {
    const actions = await renderHistory([viewing(type, 2, '20'), viewing(type, 1, '02')]);

    await chooseFromMenu(1, item);

    await waitFor(() => expect(actions[action]).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['a viewing', [viewing('movie', 2, '20'), viewing('movie', 1, '02')], 'Видалити'],
    ['the title', [viewing('movie', 1, '02')], 'Прибрати'],
  ])('names the swipe by what it takes away: %s', async (_case, items, label) => {
    await renderHistory(items);

    expect(screen.getAllByText(label)).toHaveLength(items.length);
  });
});
