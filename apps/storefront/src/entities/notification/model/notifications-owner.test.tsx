import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { notificationArrival } from './notification-arrival';
import { useForgetNotificationsOnUserChange } from './notifications-owner';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));

const UNREAD_KEY = ['notifications', 'unread-count'];

function signInAs(userId: string | null) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ user: userId ? { id: userId } : null } as ReturnType<typeof useAuth>);
}

function renderOwner(queryClient: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useForgetNotificationsOnUserChange(), { wrapper });
}

describe('useForgetNotificationsOnUserChange', () => {
  it('forgets notifications when the session ends or another user signs in', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(UNREAD_KEY, 3);
    signInAs('user-1');
    const { rerender } = renderOwner(queryClient);

    expect(queryClient.getQueryData(UNREAD_KEY)).toBeDefined();

    signInAs(null);
    rerender();

    expect(queryClient.getQueryData(UNREAD_KEY)).toBeUndefined();
  });

  it('drops a waiting arrival of the previous user', () => {
    signInAs('user-1');
    const { rerender } = renderOwner(new QueryClient());
    notificationArrival.observe({ unreadCount: 0, countOnServer: 0, latestUnreadAt: null });
    notificationArrival.observe({
      unreadCount: 1,
      countOnServer: 1,
      latestUnreadAt: '2026-12-22T07:00:00.000Z',
    });
    expect(notificationArrival.isWaiting()).toBe(true);

    signInAs(null);
    rerender();

    expect(notificationArrival.isWaiting()).toBe(false);
  });

  it('keeps notifications loaded on sign-in', () => {
    const queryClient = new QueryClient();
    signInAs(null);
    const { rerender } = renderOwner(queryClient);
    queryClient.setQueryData(UNREAD_KEY, 3);

    signInAs('user-1');
    rerender();

    expect(queryClient.getQueryData(UNREAD_KEY)).toBeDefined();
  });
});
