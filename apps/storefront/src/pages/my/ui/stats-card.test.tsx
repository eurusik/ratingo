import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { libraryApi, type WatchStats } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { StatsCard } from './stats-card';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, user: { id: 'viewer' } }),
}));
jest.mock('@/shared/api', () => ({ libraryApi: { getWatchStats: jest.fn() } }));

const thisYear = new Date().getFullYear();

function statsOf(key: string | null, minutes: number, movies: number, episodes: number) {
  return {
    period: { mode: 'month', key },
    totals: { minutes, movies: { count: movies }, episodes: { count: episodes } },
  } as WatchStats;
}

function renderCard() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <StatsCard />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return screen.getByRole('link');
}

describe('StatsCard', () => {
  it.each([
    [statsOf(`${thisYear}-12`, 3000, 6, 50), 'У грудні 50 год перегляду', '6 фільмів · 50 серій'],
    [statsOf('2020-11', 80, 1, 0), 'У листопаді 2020 року 1 год 20 хв перегляду', '1 фільм'],
    [statsOf(`${thisYear}-12`, 0, 0, 0), 'Статистика', 'Скільки часу ви дивились'],
  ])('leads to the statistics with %#', async (stats, title, details) => {
    jest.mocked(libraryApi.getWatchStats).mockResolvedValue(stats);

    const link = renderCard();

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(link).toHaveTextContent(details);
    expect(link).toHaveAttribute('href', '/my/stats');
  });

  it('stays a link when the numbers did not load', async () => {
    jest.mocked(libraryApi.getWatchStats).mockRejectedValue(new Error('failed'));

    const link = renderCard();

    await waitFor(() => expect(link).toHaveTextContent('Статистика'));
  });
});
