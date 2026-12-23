import { act, cleanup, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { notificationsApi, type NotificationList } from '@/shared/api';
import { notificationArrival } from './notification-arrival';
import { UNREAD_COUNT_KEY, latestNotificationsKey } from './notification-keys';
import {
  useIsNotificationCenterOpen,
  useNotificationCenter,
  useWatchNotifications,
} from './notification-watch';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({ notificationsApi: { unreadSummary: jest.fn() } }));

const MINUTE_MS = 60_000;
const SETTLE_MS = 10;
const FIRST = { unreadCount: 1, latestUnreadAt: '2026-12-22T07:00:00.000Z' };
const SECOND = { unreadCount: 2, latestUnreadAt: '2026-12-22T07:05:00.000Z' };
const LATEST_LIST_KEY = latestNotificationsKey(5);

const unreadSummary = jest.mocked(notificationsApi.unreadSummary);

function signIn(isAuthenticated: boolean) {
  jest.mocked(useAuth).mockReturnValue({ isAuthenticated } as ReturnType<typeof useAuth>);
}

function renderWatcher(queryClient = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  renderHook(() => useWatchNotifications(), { wrapper });
  return queryClient;
}

const passTime = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

const countOf = (queryClient: QueryClient) => queryClient.getQueryData(UNREAD_COUNT_KEY);

describe('useWatchNotifications', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['performance'] });
    signIn(true);
    unreadSummary.mockResolvedValue(FIRST);
  });

  afterEach(() => {
    cleanup();
    act(() => {
      focusManager.setFocused(undefined);
      notificationArrival.forget();
    });
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('checks once a minute while the tab is visible', async () => {
    focusManager.setFocused(true);
    renderWatcher();
    await passTime(SETTLE_MS);
    expect(unreadSummary).toHaveBeenCalledTimes(1);

    await passTime(2 * MINUTE_MS + SETTLE_MS);

    expect(unreadSummary).toHaveBeenCalledTimes(3);
  });

  it('stops while the tab is hidden and checks right after the return', async () => {
    focusManager.setFocused(true);
    renderWatcher();
    await passTime(SETTLE_MS);
    act(() => focusManager.setFocused(false));

    await passTime(5 * MINUTE_MS + SETTLE_MS);
    expect(unreadSummary).toHaveBeenCalledTimes(1);

    act(() => focusManager.setFocused(true));
    await passTime(SETTLE_MS);
    expect(unreadSummary).toHaveBeenCalledTimes(2);
  });

  it('never asks for a guest', async () => {
    signIn(false);
    renderWatcher();

    await passTime(2 * MINUTE_MS + SETTLE_MS);

    expect(unreadSummary).not.toHaveBeenCalled();
  });

  it('announces an arrival and refreshes the lists, not the count', async () => {
    focusManager.setFocused(true);
    const queryClient = renderWatcher();
    await passTime(SETTLE_MS);
    expect(countOf(queryClient)).toMatchObject(FIRST);
    queryClient.setQueryData(LATEST_LIST_KEY, { data: [] });
    expect(notificationArrival.isWaiting()).toBe(false);

    unreadSummary.mockResolvedValue(SECOND);
    await passTime(MINUTE_MS + SETTLE_MS);

    expect(notificationArrival.isWaiting()).toBe(true);
    expect(queryClient.getQueryState(LATEST_LIST_KEY)?.isInvalidated).toBe(true);
    expect(unreadSummary).toHaveBeenCalledTimes(2);
  });

  it('announces a reply that was saved late, but not a count that a failed read brings back', async () => {
    focusManager.setFocused(true);
    const queryClient = renderWatcher();
    await passTime(SETTLE_MS);
    act(() => {
      queryClient.setQueryData(UNREAD_COUNT_KEY, { ...FIRST, unreadCount: 0, countOnServer: 1 });
    });
    await passTime(MINUTE_MS + SETTLE_MS);
    expect(countOf(queryClient)).toMatchObject(FIRST);
    expect(notificationArrival.isWaiting()).toBe(false);

    unreadSummary.mockResolvedValue({ ...FIRST, unreadCount: 2 });
    await passTime(MINUTE_MS + SETTLE_MS);

    expect(notificationArrival.isWaiting()).toBe(true);
  });

  it('does not measure what is new against the count kept on the device', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(UNREAD_COUNT_KEY, FIRST, {
      updatedAt: performance.timeOrigin - MINUTE_MS,
    });
    unreadSummary.mockResolvedValue(SECOND);
    renderWatcher(queryClient);

    await passTime(SETTLE_MS);
    expect(countOf(queryClient)).toMatchObject(SECOND);

    expect(notificationArrival.isWaiting()).toBe(false);
  });
});

describe('useNotificationCenter', () => {
  afterEach(() => act(() => notificationArrival.forget()));

  it('settles a new reaction in a row that keeps its first time, so leaving it brings no late motion', () => {
    notificationArrival.observe({ ...FIRST, countOnServer: 1 });
    const shown = {
      data: [{ createdAt: FIRST.latestUnreadAt }],
      ...SECOND,
    } as NotificationList;
    const { unmount } = renderHook(() => useNotificationCenter(shown));
    unmount();

    expect(notificationArrival.observe({ ...SECOND, countOnServer: 2 })).toBe(false);
  });

  it('counts as open only while it has a list to show', () => {
    const { result: isOpen } = renderHook(() => useIsNotificationCenterOpen());
    const { rerender, unmount } = renderHook(
      (list: NotificationList | undefined) => useNotificationCenter(list),
      { initialProps: undefined as NotificationList | undefined },
    );
    expect(isOpen.current).toBe(false);

    rerender({ data: [], unreadCount: 0 } as unknown as NotificationList);
    expect(isOpen.current).toBe(true);

    unmount();
    expect(isOpen.current).toBe(false);
  });
});
