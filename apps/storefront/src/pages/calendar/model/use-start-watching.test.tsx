import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LIBRARY_LISTS_KEY } from '@/entities/library';
import { libraryApi, type UserMediaState } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { calendarEpisode } from './calendar-episode.fixture';
import { useStartWatching } from './use-start-watching';

jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: { startWatching: jest.fn() },
}));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, isAuthenticated: true }),
}));
jest.mock('@/shared/auth', () => ({
  useSignedInAction: () => (action: () => void) => action(),
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  track: jest.fn(),
}));
jest.mock('@heroui/react', () => ({
  ...jest.requireActual('@heroui/react'),
  toast: Object.assign(jest.fn(), { success: jest.fn(), danger: jest.fn() }),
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
  const { result } = renderHook(() => useStartWatching(jest.fn()), { wrapper });
  return { queryClient, result };
}

describe('useStartWatching', () => {
  beforeEach(() => jest.clearAllMocks());

  it('refreshes the library lists once the show is started', async () => {
    jest
      .mocked(libraryApi.startWatching)
      .mockResolvedValue({ mediaItemId: 'show-a', state: 'watching' } as UserMediaState);
    const { queryClient, result } = setup();

    act(() => result.current.start(calendarEpisode()));

    await waitFor(() =>
      expect(queryClient.getQueryState(WATCHING_LIST_KEY)?.isInvalidated).toBe(true),
    );
  });

  it('leaves the library lists alone when starting fails', async () => {
    jest.mocked(libraryApi.startWatching).mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { queryClient, result } = setup();

    act(() => result.current.start(calendarEpisode()));

    await waitFor(() => expect(result.current.pendingShowId).toBeUndefined());
    expect(libraryApi.startWatching).toHaveBeenCalled();
    expect(queryClient.getQueryState(WATCHING_LIST_KEY)?.isInvalidated).toBe(false);
  });
});
