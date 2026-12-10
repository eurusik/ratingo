import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi, type FollowedPerson } from '@/shared/api';
import { useFollowedPerson, useIsFollowingPerson } from './followed-people';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  fetchAllPages: jest.requireActual('@/shared/api/pages').fetchAllPages,
  peopleApi: { getFollowedIds: jest.fn(), listFollowed: jest.fn() },
}));

function signIn(isAuthenticated: boolean) {
  jest.mocked(useAuth).mockReturnValue({
    isAuthenticated,
    user: isAuthenticated ? { id: 'user-1' } : null,
  } as ReturnType<typeof useAuth>);
}

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

const VILLENEUVE = { tmdbId: 137427, name: 'Дені Вільнев' } as FollowedPerson;

beforeEach(() => jest.clearAllMocks());

describe('useIsFollowingPerson', () => {
  it('reads the followed ids of a signed-in viewer', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useIsFollowingPerson(137427), { wrapper });

    await waitFor(() => expect(result.current).toBe(true));
  });

  it('never asks the API for a guest', () => {
    signIn(false);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useIsFollowingPerson(137427), { wrapper });

    expect(result.current).toBe(false);
    expect(peopleApi.getFollowedIds).not.toHaveBeenCalled();
  });
});

describe('useFollowedPerson', () => {
  it('loads the follow only when asked', async () => {
    signIn(true);
    jest
      .mocked(peopleApi.listFollowed)
      .mockResolvedValue({ data: [VILLENEUVE], meta: { hasMore: false } } as never);
    const wrapper = wrapperFor(new QueryClient());

    const { result, rerender } = renderHook(
      ({ isEnabled }) => useFollowedPerson(137427, isEnabled),
      { wrapper, initialProps: { isEnabled: false } },
    );
    expect(peopleApi.listFollowed).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);

    rerender({ isEnabled: true });

    await waitFor(() => expect(result.current.follow).toBe(VILLENEUVE));
    expect(result.current.isLoading).toBe(false);
  });
});
