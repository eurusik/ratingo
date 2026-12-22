import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { tokenStorage, useAuth, type MeDto } from '@ratingo/web-core/auth';
import { notificationsApi } from '@/shared/api';
import { closeAuth, useAuthRequest } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { PhoneAccount } from './phone-account';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: jest.fn(),
  tokenStorage: { hasTokens: jest.fn() },
}));
jest.mock('@/shared/api', () => ({ notificationsApi: { unreadSummary: jest.fn() } }));

const uk = getDictionary('uk');
const USER = { username: 'olena', avatarUrl: null } as MeDto;

function AuthRequestProbe() {
  const request = useAuthRequest();
  return request ? <output>{request.mode}</output> : null;
}

function renderAccount({
  user = null,
  isLoading = false,
  hasTokens = false,
  unreadCount = 0,
}: {
  user?: MeDto | null;
  isLoading?: boolean;
  hasTokens?: boolean;
  unreadCount?: number;
}) {
  jest.mocked(tokenStorage.hasTokens).mockReturnValue(hasTokens);
  jest.mocked(useAuth).mockReturnValue({
    user,
    isLoading,
    isAuthenticated: user !== null,
  } as unknown as ReturnType<typeof useAuth>);
  jest.mocked(notificationsApi.unreadSummary).mockResolvedValue({
    unreadCount,
    latestUnreadAt: unreadCount > 0 ? '2026-12-22T07:00:00.000Z' : null,
  });
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider locale="uk" dictionary={uk}>
        <PhoneAccount />
        <AuthRequestProbe />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('PhoneAccount', () => {
  afterEach(() => {
    act(() => closeAuth());
    jest.clearAllMocks();
  });

  it('offers a guest to sign in', () => {
    renderAccount({});

    fireEvent.click(screen.getByRole('button', { name: uk.header.signIn }));

    expect(screen.getByRole('status')).toHaveTextContent('login');
  });

  it('keeps the place empty while the session is being checked', () => {
    const { container } = renderAccount({ isLoading: true });

    expect(container.firstElementChild).toHaveClass('min-w-23', 'min-h-tap');
    expect(container.firstElementChild).toBeEmptyDOMElement();
  });

  it('holds the place of the bell and the avatar for someone who is signed in', () => {
    const { container } = renderAccount({ isLoading: true, hasTokens: true });

    expect(container.querySelectorAll('.skeleton')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: uk.header.signIn })).not.toBeInTheDocument();
  });

  it.each([
    [9, '9'],
    [10, '9+'],
  ])('shows %i unread as %s and names the exact number', async (unreadCount, shown) => {
    renderAccount({ user: USER, unreadCount });

    const bell = await screen.findByRole('link', {
      name: `${uk.notifications.title}, непрочитаних: ${unreadCount}`,
    });
    expect(bell).toHaveTextContent(shown);
    expect(screen.getByRole('button', { name: uk.header.profile })).toHaveTextContent('O');
  });

  it('shows no counter when everything is read', async () => {
    renderAccount({ user: USER });

    const bell = await screen.findByRole('link', { name: uk.notifications.title });
    expect(bell).toHaveTextContent('');
  });
});
