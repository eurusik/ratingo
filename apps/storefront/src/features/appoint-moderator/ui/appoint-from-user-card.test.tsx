import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { useAuth } from '@ratingo/web-core/auth';
import { UserCardTrigger } from '@/entities/user';
import { moderationApi, usersApi, type TeamCandidate, type TeamMember } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { AppointFromUserCard } from './appoint-from-user-card';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { getTeam: jest.fn(), findCandidates: jest.fn(), addModerator: jest.fn() },
  usersApi: { getCard: jest.fn() },
}));

const TARAS: TeamCandidate = {
  id: 'taras',
  username: 'taras_v',
  avatarUrl: null,
  role: null,
  registeredAt: '2026-03-03T10:00:00.000Z',
  reviewsCount: 14,
};
const NAMESAKE: TeamCandidate = { ...TARAS, id: 'other', username: 'taras_v2', reviewsCount: 1 };
const MEMBER: TeamMember = {
  id: TARAS.id,
  username: TARAS.username,
  avatarUrl: null,
  isProfilePublic: true,
  role: 'moderator',
  changesCount: 0,
};

const FINE_POINTER = '(hover: hover) and (pointer: fine)';

const useMouse = () =>
  jest.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query === FINE_POINTER,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      }) as unknown as MediaQueryList,
  );

const appointingWorks = () =>
  jest.mocked(moderationApi.addModerator).mockImplementation(() => {
    const team = { members: [MEMBER] };
    jest.mocked(moderationApi.getTeam).mockResolvedValue(team);
    return Promise.resolve(team);
  });

const viewerIs = (viewer: { isAdmin: boolean }) =>
  jest.mocked(useAuth).mockReturnValue({
    ...viewer,
    user: { id: 'viewer' },
    refreshUser: jest.fn(),
  } as never);

async function openCard() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <AppointFromUserCard>
          <UserCardTrigger
            person={{ id: TARAS.id, username: TARAS.username, isProfilePublic: true }}
          >
            {TARAS.username}
          </UserCardTrigger>
        </AppointFromUserCard>
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Профіль taras_v' }));
  await screen.findByText('Профіль скоро', undefined, { timeout: 5_000 });
}

const confirmation = () =>
  screen.findByRole('dialog', { name: 'Зробити taras_v модератором?' }, { timeout: 5_000 });

beforeEach(() => {
  viewerIs({ isAdmin: true });
  jest.mocked(usersApi.getCard).mockResolvedValue({
    id: TARAS.id,
    username: TARAS.username,
    avatarUrl: null,
    joinedAt: TARAS.registeredAt,
    tracked: null,
    progressHere: null,
  });
  jest.mocked(moderationApi.getTeam).mockResolvedValue({ members: [] });
  jest.mocked(moderationApi.findCandidates).mockResolvedValue({ people: [NAMESAKE, TARAS] });
});

afterEach(() => {
  toast.clear();
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

describe('AppointFromUserCard', () => {
  it('lets an admin make the author of a review a moderator', async () => {
    appointingWorks();
    await openCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Зробити модератором' }));

    const dialog = await confirmation();
    expect(await within(dialog).findByText('3 березня 2026 · 14 відгуків')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Зробити модератором' }));

    expect(await screen.findByText('taras_v тепер модератор')).toBeInTheDocument();
    expect(moderationApi.addModerator).toHaveBeenCalledWith(TARAS.id);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByText('Модератор')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Зробити модератором' })).not.toBeInTheDocument();
  });

  it('returns to the card on a phone when the admin changes their mind', async () => {
    await openCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Зробити модератором' }));
    const dialog = await confirmation();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрити' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByText('Профіль скоро')).toBeInTheDocument();
    expect(moderationApi.addModerator).not.toHaveBeenCalled();
  });

  it('puts the hover card away before asking on a desktop', async () => {
    useMouse();
    await openCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Зробити модератором' }));

    await confirmation();
    await waitFor(() => expect(screen.queryByText('Профіль скоро')).not.toBeInTheDocument());
  });

  it('gives no role until the person is loaded', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(moderationApi.findCandidates).mockResolvedValueOnce({ people: [NAMESAKE] });
    await openCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Зробити модератором' }));

    const dialog = await confirmation();
    expect(
      await within(dialog).findByText('Не вдалося завантажити дані про людину'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Спробувати ще раз' }));

    expect(await within(dialog).findByText('3 березня 2026 · 14 відгуків')).toBeInTheDocument();
    expect(moderationApi.addModerator).not.toHaveBeenCalled();
  });

  it('names the role of a person who is already in the team', async () => {
    jest.mocked(moderationApi.getTeam).mockResolvedValue({ members: [MEMBER] });
    await openCard();

    expect(await screen.findByText('Модератор')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Зробити модератором' })).not.toBeInTheDocument();
  });

  it('shows other people the card without roles and asks for no team', async () => {
    viewerIs({ isAdmin: false });
    await openCard();

    expect(screen.queryByRole('button', { name: 'Зробити модератором' })).not.toBeInTheDocument();
    expect(moderationApi.getTeam).not.toHaveBeenCalled();
  });
});
