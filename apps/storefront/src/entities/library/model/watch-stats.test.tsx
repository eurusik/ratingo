import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type WatchStats } from '@/shared/api';
import { LIBRARY_LISTS_KEY } from './library-keys';
import { useWatchStats, type WatchPeriod } from './watch-stats';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({ libraryApi: { getWatchStats: jest.fn() } }));

const statsOf = (mode: string, key: string | null) =>
  ({ period: { mode, key } }) as unknown as WatchStats;

function signIn(id: string | null) {
  jest.mocked(useAuth).mockReturnValue({
    isAuthenticated: id !== null,
    user: id === null ? null : { id },
  } as never);
}

function renderStats(initialProps: WatchPeriod) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return {
    client,
    ...renderHook((period: WatchPeriod) => useWatchStats(period), { initialProps, wrapper }),
  };
}

describe('useWatchStats', () => {
  afterEach(() => jest.resetAllMocks());

  it('asks for the period in the time zone of the device', async () => {
    signIn('viewer');
    jest.mocked(libraryApi.getWatchStats).mockResolvedValue(statsOf('year', '2026'));
    const { result } = renderStats({ mode: 'year', at: '2026' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(libraryApi.getWatchStats).toHaveBeenCalledWith({
      period: 'year',
      at: '2026',
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  it('asks nothing for a guest', () => {
    signIn(null);
    renderStats({ mode: 'month' });

    expect(libraryApi.getWatchStats).not.toHaveBeenCalled();
  });

  it('knows the latest month under its own key as well', async () => {
    signIn('viewer');
    jest.mocked(libraryApi.getWatchStats).mockResolvedValue(statsOf('month', '2026-12'));
    const { result, rerender } = renderStats({ mode: 'month' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    rerender({ mode: 'month', at: '2026-12' });

    expect(result.current.isPlaceholderData).toBe(false);
    expect(libraryApi.getWatchStats).toHaveBeenCalledTimes(1);
  });

  it('keeps the shown period while the next one loads', async () => {
    signIn('viewer');
    jest.mocked(libraryApi.getWatchStats).mockResolvedValueOnce(statsOf('month', '2026-12'));
    const { result, rerender } = renderStats({ mode: 'month' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    jest.mocked(libraryApi.getWatchStats).mockReturnValue(new Promise(() => {}));

    rerender({ mode: 'month', at: '2026-11' });

    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data?.period.key).toBe('2026-12');
  });

  it('never shows the numbers of another account', async () => {
    signIn('viewer');
    jest.mocked(libraryApi.getWatchStats).mockResolvedValueOnce(statsOf('month', '2026-12'));
    const { result, rerender } = renderStats({ mode: 'month' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    jest.mocked(libraryApi.getWatchStats).mockReturnValue(new Promise(() => {}));

    signIn('other');
    rerender({ mode: 'month' });

    expect(result.current.data).toBeUndefined();
  });

  it('is refreshed together with the lists of the library', async () => {
    signIn('viewer');
    jest.mocked(libraryApi.getWatchStats).mockResolvedValue(statsOf('all', null));
    const { client, result } = renderStats({ mode: 'all' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await client.invalidateQueries({ queryKey: LIBRARY_LISTS_KEY });

    expect(libraryApi.getWatchStats).toHaveBeenCalledTimes(2);
  });
});
