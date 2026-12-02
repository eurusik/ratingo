import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LIBRARY_LISTS_KEY } from '@/entities/library';
import { episodeProgressApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { calendarEpisode } from './calendar-episode.fixture';
import { useEpisodeWatchToggle } from './use-episode-watch-toggle';

jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  episodeProgressApi: { markWatched: jest.fn(), markUnwatched: jest.fn() },
}));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, isAuthenticated: true }),
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  showUndoToast: jest.fn(),
  track: jest.fn(),
}));

const WATCHING_LIST_KEY = [...LIBRARY_LISTS_KEY, 'user-1', 'watching'];

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(WATCHING_LIST_KEY, []);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(() => useEpisodeWatchToggle(calendarEpisode()), { wrapper });
  return { queryClient, toggle: result.current };
}

describe('useEpisodeWatchToggle', () => {
  beforeEach(() => jest.clearAllMocks());

  it('refreshes the library lists once the mark is saved', async () => {
    jest.mocked(episodeProgressApi.markWatched).mockResolvedValue(undefined);
    const { queryClient, toggle } = setup();

    act(() => toggle(true));

    await waitFor(() =>
      expect(queryClient.getQueryState(WATCHING_LIST_KEY)?.isInvalidated).toBe(true),
    );
    expect(episodeProgressApi.markWatched).toHaveBeenCalled();
  });
});
