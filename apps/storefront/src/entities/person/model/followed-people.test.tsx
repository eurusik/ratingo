import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi, type PersonFollow } from '@/shared/api';
import { FOLLOW_MUTATION_KEY } from './follow-changes';
import {
  useFollowedPeopleCount,
  useFollowedPeopleTally,
  useFollowingState,
  useIsFollowingPerson,
  usePersonFollow,
} from './followed-people';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  peopleApi: { getFollowedIds: jest.fn(), getFollow: jest.fn() },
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

const FOLLOW: PersonFollow = {
  tmdbId: 137427,
  followedAt: '2026-12-01T10:00:00.000Z',
  notifyGroups: ['directing'],
};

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

describe('useFollowingState', () => {
  it('is unknown while the session loads', () => {
    jest
      .mocked(useAuth)
      .mockReturnValue({ isLoading: true, isAuthenticated: false, user: null } as ReturnType<
        typeof useAuth
      >);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useFollowingState(137427), { wrapper });

    expect(result.current).toBe('unknown');
  });

  it('knows a guest does not follow', () => {
    signIn(false);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useFollowingState(137427), { wrapper });

    expect(result.current).toBe('not-following');
  });

  it('stays unknown until the followed ids arrive, then answers', async () => {
    signIn(true);
    let resolveIds: (ids: number[]) => void = () => {};
    jest
      .mocked(peopleApi.getFollowedIds)
      .mockReturnValue(new Promise((resolve) => (resolveIds = resolve)));
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useFollowingState(137427), { wrapper });

    expect(result.current).toBe('unknown');
    act(() => resolveIds([137427]));
    await waitFor(() => expect(result.current).toBe('following'));
  });
});

describe('useFollowingState when the ids fail', () => {
  it('settles on not following so the hint can show', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockRejectedValue(new Error('500'));
    const wrapper = wrapperFor(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

    const { result } = renderHook(() => useFollowingState(137427), { wrapper });

    await waitFor(() => expect(result.current).toBe('not-following'));
  });
});

describe('useFollowedPeopleCount', () => {
  it('counts the followed people from the shared ids', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427, 1190668]);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useFollowedPeopleCount(), { wrapper });

    await waitFor(() => expect(result.current).toBe(2));
  });

  it('has no count for a guest', () => {
    signIn(false);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useFollowedPeopleCount(), { wrapper });

    expect(result.current).toBeUndefined();
    expect(peopleApi.getFollowedIds).not.toHaveBeenCalled();
  });
});

describe('useFollowedPeopleTally', () => {
  it('reports a failed read with the count still unknown', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockRejectedValue(new Error('down'));
    const wrapper = wrapperFor(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

    const { result } = renderHook(() => useFollowedPeopleTally(), { wrapper });

    await waitFor(() => expect(result.current.hasFailed).toBe(true));
    expect(result.current.count).toBeUndefined();
  });

  it('counts the followed people once they load', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => useFollowedPeopleTally(), { wrapper });

    await waitFor(() => expect(result.current).toEqual({ count: 1, hasFailed: false }));
  });
});

describe('usePersonFollow', () => {
  it('reads the follow only when asked', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollow).mockResolvedValue(FOLLOW);
    const wrapper = wrapperFor(new QueryClient());

    const { result, rerender } = renderHook(({ isEnabled }) => usePersonFollow(137427, isEnabled), {
      wrapper,
      initialProps: { isEnabled: false },
    });
    expect(peopleApi.getFollow).not.toHaveBeenCalled();
    expect(result.current.status).toBe('loading');

    rerender({ isEnabled: true });

    await waitFor(() => expect(result.current).toEqual({ status: 'ready', follow: FOLLOW }));
    expect(peopleApi.getFollow).toHaveBeenCalledWith(137427);
  });

  it('offers a retry when the read fails', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollow).mockRejectedValue(new Error('500'));
    const wrapper = wrapperFor(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

    const { result } = renderHook(() => usePersonFollow(137427, true), { wrapper });

    await waitFor(() => expect(result.current.status).toBe('failed'));
    jest.mocked(peopleApi.getFollow).mockResolvedValue(FOLLOW);
    if (result.current.status === 'failed') result.current.retry();
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', follow: FOLLOW }));
  });

  it('tells a person who is not followed apart from a failed read', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollow).mockResolvedValue(null);
    const wrapper = wrapperFor(new QueryClient());

    const { result } = renderHook(() => usePersonFollow(137427, true), { wrapper });

    await waitFor(() => expect(result.current).toEqual({ status: 'not-following' }));
  });

  it('keeps loading while a follow change for the person is on its way', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollow).mockResolvedValue(null);
    const wrapper = wrapperFor(new QueryClient());
    const { result } = renderHook(
      () => {
        const change = useMutation({
          mutationKey: FOLLOW_MUTATION_KEY,
          mutationFn: () => new Promise<never>(() => {}),
        });
        return { state: usePersonFollow(137427, true), change };
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.state).toEqual({ status: 'not-following' }));

    act(() =>
      result.current.change.mutate({
        person: { tmdbId: 137427 },
        change: { kind: 'follow' },
      } as never),
    );

    await waitFor(() => expect(result.current.state).toEqual({ status: 'loading' }));
  });

  it('ignores a change for someone else', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollow).mockResolvedValue(null);
    const wrapper = wrapperFor(new QueryClient());
    const { result } = renderHook(
      () => {
        const change = useMutation({
          mutationKey: FOLLOW_MUTATION_KEY,
          mutationFn: () => new Promise<never>(() => {}),
        });
        return { state: usePersonFollow(137427, true), change };
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.state).toEqual({ status: 'not-following' }));

    act(() =>
      result.current.change.mutate({
        person: { tmdbId: 287 },
        change: { kind: 'follow' },
      } as never),
    );

    expect(result.current.state).toEqual({ status: 'not-following' });
  });

  it('keeps following through a role change queued after the follow', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    const wrapper = wrapperFor(new QueryClient());
    const { result } = renderHook(
      () => {
        const change = useMutation({
          mutationKey: FOLLOW_MUTATION_KEY,
          mutationFn: () => new Promise<never>(() => {}),
        });
        return { isFollowing: useIsFollowingPerson(137427), change };
      },
      { wrapper },
    );
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());

    act(() => {
      result.current.change.mutate({
        person: { tmdbId: 137427 },
        change: { kind: 'follow' },
      } as never);
      result.current.change.mutate({
        person: { tmdbId: 137427 },
        change: { kind: 'roles' },
      } as never);
    });

    await waitFor(() => expect(result.current.isFollowing).toBe(true));
  });
});
