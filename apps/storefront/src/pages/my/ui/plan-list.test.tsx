import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type SavedItem } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { LibraryActions } from '../model/library-actions';
import { LibraryMovesProvider } from '../model/library-moves';
import { PlanList } from './plan-list';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: { getSaved: jest.fn() },
}));

function savedTitle(
  type: 'movie' | 'show',
  state: SavedItem['state'],
  rating: number | null = null,
): SavedItem {
  return {
    id: 'saved-id',
    mediaItemId: 'title-id',
    list: 'for_later',
    reasonKey: null,
    createdAt: '2026-11-01T00:00:00Z',
    activeSubscriptionTriggers: [],
    state,
    rating,
    mediaSummary: { id: 'title-id', type, title: 'Андор', slug: 'andor', poster: null },
  };
}

async function renderPlan(item: SavedItem, actions: Partial<LibraryActions> = {}) {
  jest.mocked(libraryApi.getSaved).mockImplementation(async (list) => ({
    data: list === 'for_later' ? [item] : [],
    meta: { count: 1, total: 1, limit: 100, offset: 0, hasMore: false },
  }));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <LibraryMovesProvider>
          <PlanList actions={actions as LibraryActions} />
        </LibraryMovesProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('Андор');
}

async function openMenu() {
  const [more] = screen.getAllByRole('button', { name: 'Ще дії: Андор' });
  fireEvent.click(more);
  await screen.findByRole('menu');
  return screen.getAllByRole('menuitem').map((item) => item.textContent);
}

describe('PlanList', () => {
  beforeEach(() => {
    jest
      .mocked(useAuth)
      .mockReturnValue({ isAuthenticated: true, user: { id: 'user-1' } } as ReturnType<
        typeof useAuth
      >);
  });

  it('offers to start a show the viewer has not seen', async () => {
    await renderPlan(savedTitle('show', 'planned'));

    expect(screen.getByRole('button', { name: /Почати/ })).toBeInTheDocument();
    expect(screen.queryByText('Ще раз')).not.toBeInTheDocument();
    expect(await openMenu()).toContain('Почати дивитись');
  });

  it.each(['caught_up', 'completed'] as const)(
    'marks a %s show as one to watch again and starts it over',
    async (state) => {
      const startOver = jest.fn();
      const start = jest.fn();
      await renderPlan(savedTitle('show', state), { startOver, start });

      expect(screen.getByText('Ще раз')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Почати дивитись ще раз: Андор' }));

      expect(startOver).toHaveBeenCalledWith(
        expect.objectContaining({ lists: ['for_later'] }),
        expect.stringMatching(/^[0-9a-f-]{36}$/),
      );
      expect(start).not.toHaveBeenCalled();
      const menu = await openMenu();
      expect(menu).toContain('Дивлюсь ще раз');
      expect(menu).not.toContain('Почати дивитись');
    },
  );

  it.each([
    ['completed', savedTitle('movie', 'completed')],
    ['rated', savedTitle('movie', 'planned', 80)],
  ])('marks a %s movie as one to watch again and records a new viewing', async (_case, item) => {
    const watchMovieAgain = jest.fn();
    await renderPlan(item, { watchMovieAgain });

    expect(screen.getByText('Ще раз')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Переглянуто ще раз: Андор' }));

    expect(watchMovieAgain).toHaveBeenCalledWith(
      expect.objectContaining({ lists: ['for_later'] }),
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      expect.anything(),
    );
  });

  it('marks a movie seen for the first time as watched', async () => {
    const markMovieWatched = jest.fn();
    await renderPlan(savedTitle('movie', 'planned'), { markMovieWatched });

    fireEvent.click(screen.getByRole('button', { name: 'Переглянуто: Андор' }));

    expect(markMovieWatched).toHaveBeenCalled();
  });

  it('leaves a movie that was never watched without the mark', async () => {
    await renderPlan(savedTitle('movie', null));

    expect(screen.queryByText('Ще раз')).not.toBeInTheDocument();
  });
});
