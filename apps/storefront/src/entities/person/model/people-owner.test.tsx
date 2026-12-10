import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi } from '@/shared/api';
import { FOLLOWED_PERSON_IDS_KEY } from './followed-people-keys';
import { FOLLOW_MUTATION_KEY } from './follow-changes';
import { useIsFollowingPerson } from './followed-people';
import { useForgetPeopleOnUserChange } from './people-owner';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({ peopleApi: { getFollowedIds: jest.fn() } }));

function signInAs(userId: string | null) {
  jest.mocked(useAuth).mockReturnValue({
    user: userId ? { id: userId } : null,
    isAuthenticated: userId !== null,
  } as ReturnType<typeof useAuth>);
}

function renderOwner(queryClient: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useForgetPeopleOnUserChange(), { wrapper });
}

describe('useForgetPeopleOnUserChange', () => {
  it('forgets followed people when the session ends', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(FOLLOWED_PERSON_IDS_KEY, [137427]);
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);

    signInAs(null);
    rerender();

    expect(queryClient.getQueryData(FOLLOWED_PERSON_IDS_KEY)).toBeUndefined();
  });

  it('forgets followed people when another user signs in', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(FOLLOWED_PERSON_IDS_KEY, [137427]);
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);

    signInAs('user-2');
    rerender();

    expect(queryClient.getQueryData(FOLLOWED_PERSON_IDS_KEY)).toBeUndefined();
  });

  it('keeps them while the same user stays signed in', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(FOLLOWED_PERSON_IDS_KEY, [137427]);
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);

    rerender();

    expect(queryClient.getQueryData(FOLLOWED_PERSON_IDS_KEY)).toEqual([137427]);
  });

  it('drops pending follow changes of the previous user', () => {
    const queryClient = new QueryClient();
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);
    queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey: FOLLOW_MUTATION_KEY,
        mutationFn: () => new Promise(() => {}),
      })
      .execute({ person: { tmdbId: 137427 }, change: { kind: 'unfollow' } })
      .catch(() => null);

    signInAs('user-2');
    rerender();

    expect(queryClient.getMutationCache().findAll({ mutationKey: FOLLOW_MUTATION_KEY })).toEqual(
      [],
    );
  });

  it('never renders the previous user’s follows for the next user, not even once', async () => {
    const queryClient = new QueryClient();
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    signInAs('user-1');
    const seen: { userId: string | null; isFollowing: boolean }[] = [];
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { rerender } = renderHook(
      () => {
        useForgetPeopleOnUserChange();
        const isFollowing = useIsFollowingPerson(137427);
        seen.push({ userId: useAuth().user?.id ?? null, isFollowing });
      },
      { wrapper },
    );
    await waitFor(() => expect(seen.at(-1)).toEqual({ userId: 'user-1', isFollowing: true }));

    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    signInAs('user-2');
    rerender();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalledTimes(2));

    expect(
      seen.filter(({ userId }) => userId === 'user-2').some(({ isFollowing }) => isFollowing),
    ).toBe(false);
  });
});
