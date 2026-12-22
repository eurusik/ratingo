import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { notificationsApi } from '@/shared/api';
import { useReadFromBanner } from './read-from-banner';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({ notificationsApi: { markAsRead: jest.fn() } }));

const markAsRead = jest.mocked(notificationsApi.markAsRead);

function openAt(address: string, isAuthenticated = true) {
  window.history.replaceState(null, '', address);
  jest.mocked(useAuth).mockReturnValue({ isAuthenticated } as ReturnType<typeof useAuth>);
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  renderHook(() => useReadFromBanner(), { wrapper });
}

describe('useReadFromBanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    markAsRead.mockResolvedValue({} as never);
  });

  it('reads every notification of the banner and keeps the thread in the address', async () => {
    openAt('/shows/andor/reviews#thread=r-1&reply=a-1&notification=n-1,n-2');

    await waitFor(() => expect(markAsRead).toHaveBeenCalledTimes(2));
    expect(markAsRead).toHaveBeenCalledWith('n-1');
    expect(markAsRead).toHaveBeenCalledWith('n-2');
    expect(window.location.hash).toBe('#thread=r-1&reply=a-1');
  });

  it('leaves the notification in the address until the reader is signed in', () => {
    openAt('/shows/andor#notification=n-1', false);

    expect(markAsRead).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#notification=n-1');
  });

  it('ignores an ordinary address', () => {
    openAt('/shows/andor#seasons');

    expect(markAsRead).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#seasons');
  });
});
