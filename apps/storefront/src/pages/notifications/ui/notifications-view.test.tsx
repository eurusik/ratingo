import { toast } from '@heroui/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { notificationsApi, type NotificationItem } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { NotificationsView } from './notifications-view';

const push = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: jest.fn(), back: jest.fn() }),
  usePathname: () => '/notifications',
}));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  notificationsApi: {
    list: jest.fn(),
    unreadSummary: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  },
}));
jest.mock('@/features/turn-on-push', () => ({ PushOfferCard: () => null }));
jest.mock('@/widgets/library-nav', () => ({
  LibraryShell: ({ header, children }: { header: ReactNode; children: ReactNode }) => (
    <>
      {header}
      {children}
    </>
  ),
}));

const CAUGHT_UP = getDictionary('uk').notifications.allCaughtUp.title;
const api = jest.mocked(notificationsApi);

function premiere(title: string, hour: string, isRead = false): NotificationItem {
  return {
    id: title,
    trigger: 'release',
    isRead,
    createdAt: `2026-12-29T${hour}:00:00.000Z`,
    mediaSummary: { id: title, type: 'movie', title, slug: title, poster: null },
  } as never;
}

function serverHas(...items: NotificationItem[]) {
  const unreadCount = items.filter((item) => !item.isRead).length;
  api.list.mockImplementation(async (_limit, _offset, unreadOnly) => ({
    ...({} as Awaited<ReturnType<typeof notificationsApi.list>>),
    data: unreadOnly ? items.filter((item) => !item.isRead) : items,
    unreadCount,
    hasMore: false,
  }));
  api.unreadSummary.mockResolvedValue({ unreadCount } as never);
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function openPage() {
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <NotificationsView />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

const shownTitles = () =>
  screen.queryAllByRole('listitem').map((row) => row.querySelector('a')?.getAttribute('href'));
const openRow = async (title: string) => {
  const link = await screen.findByRole('link', { name: new RegExp(title) });
  link.addEventListener('click', (event) => event.preventDefault());
  fireEvent.click(link);
  await waitFor(() => expect(api.markAsRead).toHaveBeenCalledWith(title));
};

describe('NotificationsView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    queryClient.clear();
    api.markAsRead.mockResolvedValue({} as never);
    api.markAllAsRead.mockResolvedValue({} as never);
  });
  afterEach(() => act(() => toast.clear()));

  it('keeps the last unread notification in place after it was opened', async () => {
    serverHas(premiere('dune', '10'));
    openPage();

    await openRow('dune');

    await waitFor(() => expect(screen.queryByText(/, непрочитане/)).not.toBeInTheDocument());
    expect(shownTitles()).toEqual(['/movies/dune']);
    expect(screen.queryByText(CAUGHT_UP)).not.toBeInTheDocument();
  });

  it('leaves for the next screen only after the row looks read', async () => {
    serverHas(premiere('dune', '12'), premiere('heat', '10'));
    openPage();
    const link = await screen.findByRole('link', { name: /dune/ });
    await screen.findByText('Непрочитані: 2');
    api.markAsRead.mockImplementation(async () => {
      serverHas(premiere('dune', '12', true), premiere('heat', '10'));
      return {} as never;
    });
    push.mockImplementation(() => {
      expect(link).not.toHaveTextContent('непрочитане');
      expect(screen.getByText('Непрочитані: 1')).toBeInTheDocument();
    });

    fireEvent.click(link);
    expect(push).not.toHaveBeenCalled();

    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(push.mock.results[0].type).toBe('return');
  });

  it('keeps an opened notification in its place when the list is loaded again', async () => {
    serverHas(premiere('dune', '12'), premiere('andor', '11'), premiere('heat', '10'));
    openPage();
    await openRow('andor');

    serverHas(premiere('dune', '12'), premiere('andor', '11', true), premiere('heat', '10'));
    await act(() => queryClient.refetchQueries());

    expect(shownTitles()).toEqual(['/movies/dune', '/movies/andor', '/movies/heat']);
  });

  it('removes a notification that was marked as read without opening', async () => {
    serverHas(premiere('dune', '12'), premiere('heat', '10'));
    openPage();
    await screen.findByRole('link', { name: /dune/ });

    fireEvent.click(screen.getAllByRole('button', { name: /Прочитано/, hidden: true })[0]);

    await waitFor(() => expect(shownTitles()).toEqual(['/movies/heat']));
  });

  it('forgets opened notifications when the filter changes', async () => {
    serverHas(premiere('dune', '12'));
    openPage();
    await openRow('dune');
    serverHas(premiere('dune', '12', true));

    fireEvent.click(screen.getByText('Усі'));
    await screen.findByRole('link', { name: /dune/ });
    fireEvent.click(screen.getByText(/^Непрочитані/));

    expect(await screen.findByText(CAUGHT_UP)).toBeInTheDocument();
  });

  it('forgets opened notifications when everything is marked as read', async () => {
    serverHas(premiere('dune', '12'), premiere('heat', '10'));
    openPage();
    await openRow('dune');

    fireEvent.click(screen.getAllByRole('button', { name: 'Прочитати всі' })[0]);

    expect(await screen.findByText(CAUGHT_UP)).toBeInTheDocument();
  });
});
