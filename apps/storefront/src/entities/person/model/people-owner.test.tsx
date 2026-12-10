import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { followedPersonIdsKey } from './followed-people-keys';
import { useForgetPeopleOnUserChange } from './people-owner';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));

function signInAs(userId: string | null) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ user: userId ? { id: userId } : null } as ReturnType<typeof useAuth>);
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
    queryClient.setQueryData(followedPersonIdsKey('user-1'), [137427]);
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);

    signInAs(null);
    rerender();

    expect(queryClient.getQueryData(followedPersonIdsKey('user-1'))).toBeUndefined();
  });

  it('forgets followed people when another user signs in', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(followedPersonIdsKey('user-1'), [137427]);
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);

    signInAs('user-2');
    rerender();

    expect(queryClient.getQueryData(followedPersonIdsKey('user-1'))).toBeUndefined();
  });

  it('keeps them while the same user stays signed in', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(followedPersonIdsKey('user-1'), [137427]);
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);

    rerender();

    expect(queryClient.getQueryData(followedPersonIdsKey('user-1'))).toEqual([137427]);
  });
});
