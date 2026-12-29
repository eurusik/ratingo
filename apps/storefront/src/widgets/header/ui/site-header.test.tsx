import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { tokenStorage, useAuth, type MeDto } from '@ratingo/web-core/auth';
import { openSearch } from '@/features/search';
import { notificationsApi } from '@/shared/api';
import { closeAuth, useAuthRequest } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { PHONE_HEADER_LINE } from '@/shared/ui';
import { SiteHeader } from './site-header';

let pathname = '/';

jest.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: jest.fn(),
  tokenStorage: { hasTokens: jest.fn(() => false) },
}));
jest.mock('@/features/search', () => ({
  openSearch: jest.fn(),
  SearchShortcutKbd: () => <kbd>⌘K</kbd>,
}));
jest.mock('@/shared/api', () => ({
  notificationsApi: {
    list: jest.fn(),
    unreadSummary: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  },
}));

const uk = getDictionary('uk');

const USER = {
  username: 'ivan_42',
  email: 'ivan@example.com',
  avatarUrl: null,
  stats: { moviesRated: 42, showsRated: 18, watchlistCount: 77 },
} as MeDto;

function mockSession(user: MeDto | null, isLoading = false) {
  jest.mocked(useAuth).mockReturnValue({
    user,
    isLoading,
    isAuthenticated: user !== null,
    isAdmin: false,
    logout: jest.fn(),
  } as unknown as ReturnType<typeof useAuth>);
}

function AuthRequestProbe() {
  const request = useAuthRequest();
  return request ? <output>{request.mode}</output> : null;
}

function renderHeader() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        <SiteHeader />
        <AuthRequestProbe />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('SiteHeader', () => {
  beforeEach(() => {
    pathname = '/';
    jest
      .mocked(notificationsApi.unreadSummary)
      .mockResolvedValue({ unreadCount: 2, latestUnreadAt: '2026-12-22T07:00:00.000Z' });
  });

  afterEach(() => {
    act(() => closeAuth());
    jest.clearAllMocks();
  });

  it('marks the current section and opens search from the header field', () => {
    mockSession(null);
    pathname = '/calendar';
    renderHeader();

    const navigation = screen.getByRole('navigation', { name: uk.nav.label });
    expect(within(navigation).getByRole('link', { name: uk.nav.calendar })).toHaveAttribute(
      'aria-current',
      'page',
    );

    fireEvent.click(screen.getByRole('button', { name: new RegExp(uk.search.trigger) }));
    expect(openSearch).toHaveBeenCalledTimes(1);
  });

  it('lets a guest open sign-in', () => {
    mockSession(null);
    renderHeader();

    fireEvent.click(screen.getAllByRole('button', { name: uk.header.signIn })[0]);

    expect(screen.getByRole('status')).toHaveTextContent('login');
  });

  it('shows the phone account next to the logo on Today', async () => {
    mockSession(USER);
    renderHeader();

    expect(
      await screen.findByRole('link', { name: 'Сповіщення, непрочитаних: 2' }),
    ).toHaveAttribute('href', '/notifications');
    expect(screen.queryByRole('button', { name: uk.header.signIn })).not.toBeInTheDocument();
  });

  it('puts the logo and the account on the same line as the headers of other pages', () => {
    mockSession(USER);
    renderHeader();

    expect(screen.getByRole('link', { name: uk.nav.home }).parentElement).toHaveClass(
      ...PHONE_HEADER_LINE.split(' '),
    );
  });

  it('leaves the phone account to the page outside Today', () => {
    mockSession(USER);
    pathname = '/browse';
    renderHeader();

    const accountControls = screen.getByRole('button', { name: uk.header.profile }).parentElement;
    expect(accountControls).toHaveClass('hidden', 'md:flex');
    expect(screen.queryByRole('link', { name: /Сповіщення/ })).not.toBeInTheDocument();
  });

  it.each([
    ['an admin', { role: 'admin', moderation: { role: 'admin' } }, 'Профіль, роль: Адмін'],
    [
      'a moderator',
      { role: 'user', moderation: { role: 'moderator' } },
      'Профіль, роль: Модератор',
    ],
    ['a viewer', { role: 'user', moderation: { role: null } }, 'Профіль'],
    ['a viewer remembered before the role existed', { role: 'user' }, 'Профіль'],
  ])('names the role of %s on the profile button', (_, access, name) => {
    mockSession({ ...USER, ...access } as MeDto);
    pathname = '/browse';
    renderHeader();

    expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });

  it('holds the place of the bell and the avatar on desktop for someone who is signed in', () => {
    jest.mocked(tokenStorage.hasTokens).mockReturnValue(true);
    mockSession(null, true);
    pathname = '/browse';
    renderHeader();

    expect(screen.getByRole('banner').querySelectorAll('.skeleton')).toHaveLength(2);
    expect(screen.queryByText(uk.header.signIn)).not.toBeInTheDocument();
    jest.mocked(tokenStorage.hasTokens).mockReturnValue(false);
  });

  it('keeps the sign-in space but hides it while the session is being checked', () => {
    mockSession(null, true);
    renderHeader();

    expect(screen.queryByRole('button', { name: uk.header.signIn })).not.toBeInTheDocument();
    expect(screen.getByText(uk.header.signIn).closest('[aria-hidden]')).toHaveClass('invisible');
  });
});
