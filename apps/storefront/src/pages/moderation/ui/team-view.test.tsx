import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { moderationApi, type RoleEvent, type TeamCandidate, type TeamMember } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { TeamView } from './team-view';

jest.mock('next/navigation', () => ({
  usePathname: () => '/moderation/team',
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: {
    getTeam: jest.fn(),
    getRoleHistory: jest.fn(),
    findCandidates: jest.fn(),
    addModerator: jest.fn(),
    removeModerator: jest.fn(),
  },
}));

const member = (overrides: Partial<TeamMember> = {}): TeamMember => ({
  id: 'taras',
  username: 'taras_v',
  avatarUrl: null,
  isProfilePublic: true,
  role: 'moderator',
  changesCount: 0,
  ...overrides,
});

const ADMIN = member({ id: 'owner', username: 'owner', role: 'admin', changesCount: 3 });

const candidate = (overrides: Partial<TeamCandidate> = {}): TeamCandidate => ({
  id: 'taras',
  username: 'taras_v',
  avatarUrl: null,
  role: null,
  registeredAt: '2026-03-03T10:00:00.000Z',
  reviewsCount: 14,
  ...overrides,
});

const roleEvent = (overrides: Partial<RoleEvent> = {}): RoleEvent => ({
  id: 'event',
  action: 'granted',
  person: { username: 'taras_v' },
  actor: { username: 'owner' },
  createdAt: '2026-12-12T10:00:00.000Z',
  ...overrides,
});

const MENU_OF_TARAS = 'Дії: taras_v';

const signedInAs = (viewer: { isAdmin: boolean }) =>
  jest.mocked(useAuth).mockReturnValue({
    ...viewer,
    canModerate: true,
    refreshUser: jest.fn(),
    isAuthenticated: true,
    isLoading: false,
  } as never);

const teamIs = (...members: TeamMember[]) =>
  jest.mocked(moderationApi.getTeam).mockResolvedValue({ members });

function renderTeam() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <TeamView />
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

async function searchFor(name: string) {
  renderTeam();
  await screen.findByText('owner');
  fireEvent.click(screen.getAllByRole('button', { name: 'Додати модератора' })[0]);
  const field = await screen.findByRole('searchbox', { name: 'Імʼя на Ratingo' });
  fireEvent.change(field, { target: { value: name } });
  return field;
}

async function pick(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }));
  return screen.findByRole('dialog', { name: `Зробити ${name} модератором?` });
}

const appointIn = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole('button', { name: 'Зробити модератором' }));

async function choose(item: string) {
  fireEvent.click(await screen.findByRole('button', { name: MENU_OF_TARAS }));
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
}

beforeEach(() => {
  signedInAs({ isAdmin: true });
  jest.mocked(moderationApi.getRoleHistory).mockResolvedValue({ events: [] });
});

afterEach(() => {
  onlineManager.setOnline(true);
  act(() => toast.clear());
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

describe('TeamView', () => {
  it('shows who is in the team and how much each one changed', async () => {
    teamIs(ADMIN, member({ changesCount: 5 }));
    renderTeam();

    const admin = (await screen.findByText('owner')).closest('li')!;
    const moderator = screen.getByText('taras_v').closest('li')!;
    expect(admin).toHaveTextContent('3 зміни');
    expect(admin).toHaveTextContent('Адмін');
    expect(moderator).toHaveTextContent('5 змін');
    expect(moderator).toHaveTextContent('Модератор');
    expect(within(admin).queryByRole('button', { name: /Дії/ })).not.toBeInTheDocument();
  });

  it('gives a moderator the list without the controls', async () => {
    signedInAs({ isAdmin: false });
    teamIs(ADMIN, member());
    renderTeam();

    expect(await screen.findByText('taras_v')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Додати модератора' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: MENU_OF_TARAS })).not.toBeInTheDocument();
    expect(moderationApi.getRoleHistory).not.toHaveBeenCalled();
  });

  it('offers to load the team again after a failure', async () => {
    jest.mocked(moderationApi.getTeam).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    teamIs(ADMIN);
    renderTeam();

    expect(await screen.findByText('Не вдалося завантажити команду')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));

    expect(await screen.findByText('owner')).toBeInTheDocument();
  });
});

describe('adding a moderator', () => {
  beforeEach(() => teamIs(ADMIN));

  it('finds the person by the name typed with @ and adds them after a confirmation', async () => {
    jest.mocked(moderationApi.findCandidates).mockResolvedValue({ people: [candidate()] });
    jest.mocked(moderationApi.addModerator).mockResolvedValue({ members: [ADMIN, member()] });
    await searchFor(' @tar ');

    const dialog = await pick('taras_v');
    expect(moderationApi.findCandidates).toHaveBeenCalledWith('tar', expect.anything());
    expect(dialog).toHaveTextContent('3 березня 2026 · 14 відгуків');
    expect(moderationApi.addModerator).not.toHaveBeenCalled();
    teamIs(ADMIN, member());
    appointIn(dialog);

    expect(await screen.findByText('taras_v тепер модератор')).toBeInTheDocument();
    expect(moderationApi.addModerator).toHaveBeenCalledWith('taras');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: MENU_OF_TARAS })).toBeInTheDocument();
  });

  it('searches for nothing until two letters are typed', async () => {
    await searchFor(' @t ');

    expect(screen.getByText(/Імʼя видно біля відгуку людини/)).toBeInTheDocument();
    expect(moderationApi.findCandidates).not.toHaveBeenCalled();
  });

  it('is not a sign-in field, so the phone offers no saved password over it', async () => {
    expect(await searchFor('')).not.toHaveAttribute('name', 'username');
  });

  it('says when nobody has this name', async () => {
    jest.mocked(moderationApi.findCandidates).mockResolvedValue({ people: [] });
    await searchFor('nobody');

    expect(await screen.findByText('Нікого не знайшли')).toBeInTheDocument();
  });

  it('offers to search again after a failure', async () => {
    jest.mocked(moderationApi.findCandidates).mockRejectedValueOnce(new TypeError('Offline'));
    await searchFor('taras');
    expect(await screen.findByText('Не вдалося знайти людей')).toBeInTheDocument();

    jest.mocked(moderationApi.findCandidates).mockResolvedValue({ people: [candidate()] });
    fireEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));
    expect(await screen.findByRole('button', { name: /taras_v/ })).toBeInTheDocument();
  });

  it('shows the role of people in the team and does not let pick them', async () => {
    jest.mocked(moderationApi.findCandidates).mockResolvedValue({
      people: [candidate({ role: 'moderator' })],
    });
    await searchFor('taras');

    const row = (await screen.findByText('taras_v')).closest('li')!;
    expect(row).toHaveTextContent('Модератор');
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it('warns about an account created a moment ago', async () => {
    jest.mocked(moderationApi.findCandidates).mockResolvedValue({
      people: [candidate({ registeredAt: new Date().toISOString(), reviewsCount: 0 })],
    });
    await searchFor('taras');

    expect(await screen.findByText('Акаунт створено сьогодні')).toBeInTheDocument();
    expect(await pick('taras_v')).toHaveTextContent(
      'Акаунт створено сьогодні. Перевірте, що це саме та людина.',
    );
  });

  it('returns to the found people when the confirmation is closed', async () => {
    jest.mocked(moderationApi.findCandidates).mockResolvedValue({ people: [candidate()] });
    await searchFor('taras');
    const dialog = await pick('taras_v');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрити' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByRole('searchbox', { name: 'Імʼя на Ratingo' })).toHaveValue('taras');
    expect(moderationApi.addModerator).not.toHaveBeenCalled();
  });

  it.each([
    ['RESOURCE_NOT_FOUND', 404, 'Цього акаунта вже немає.', 'Зробити модератором'],
    ['RESOURCE_CONFLICT', 409, 'Це адмін, доступ уже є.', 'Зробити модератором'],
    ['INTERNAL_ERROR', 500, 'Не вдалося зберегти. Роль не змінилася.', 'Спробувати ще раз'],
  ])('explains %s and stays open', async (code, status, message, action) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(moderationApi.findCandidates).mockResolvedValue({ people: [candidate()] });
    jest.mocked(moderationApi.addModerator).mockRejectedValue(new ApiError(code, status, code));
    await searchFor('taras');
    const dialog = await pick('taras_v');
    appointIn(dialog);

    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: action })).toBeInTheDocument();
  });

  it('says at once that nobody was added without a connection', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(moderationApi.findCandidates).mockResolvedValue({ people: [candidate()] });
    jest.mocked(moderationApi.addModerator).mockRejectedValue(new TypeError('Failed to fetch'));
    await searchFor('taras');
    const dialog = await pick('taras_v');
    act(() => onlineManager.setOnline(false));
    appointIn(dialog);

    expect(
      await within(dialog).findByText('Не вдалося зберегти. Роль не змінилася.'),
    ).toBeInTheDocument();
  });
});

describe('the history of access', () => {
  beforeEach(() => teamIs(ADMIN));

  it('tells who gave and took the access, also for deleted accounts', async () => {
    jest.mocked(moderationApi.getRoleHistory).mockResolvedValue({
      events: [
        roleEvent(),
        roleEvent({ id: 'revoked', action: 'revoked', person: null }),
        roleEvent({ id: 'orphan', actor: null }),
      ],
    });
    renderTeam();

    const history = await screen.findByRole('region', { name: 'Історія доступу' });
    expect(await within(history).findByText('owner додає taras_v')).toBeInTheDocument();
    expect(
      within(history).getByText('owner забирає доступ у видалений акаунт'),
    ).toBeInTheDocument();
    expect(within(history).getByText('Видалений акаунт додає taras_v')).toBeInTheDocument();
  });

  it('offers to load it again after a failure and keeps the team', async () => {
    jest.mocked(moderationApi.getRoleHistory).mockRejectedValueOnce(new TypeError('Offline'));
    renderTeam();

    expect(await screen.findByText('Не вдалося завантажити історію доступу')).toBeInTheDocument();
    expect(screen.getByText('owner')).toBeInTheDocument();
  });
});

describe('taking the access back', () => {
  async function confirmRemoval(isOnline = true) {
    teamIs(ADMIN, member());
    renderTeam();
    await choose('Забрати доступ');
    const dialog = await screen.findByRole('alertdialog', { name: 'Забрати доступ у taras_v?' });
    act(() => onlineManager.setOnline(isOnline));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Забрати' }));
  }

  it('removes the person from the list at once', async () => {
    jest.mocked(moderationApi.removeModerator).mockReturnValue(new Promise(() => {}));
    await confirmRemoval();

    await waitFor(() => expect(screen.queryByText('taras_v')).not.toBeInTheDocument());
    expect(moderationApi.removeModerator).toHaveBeenCalledWith('taras');
  });

  it.each([
    ['the request fails', true],
    ['there is no connection', false],
  ])('brings the person back when %s', async (_reason, isOnline) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(moderationApi.removeModerator).mockRejectedValue(new TypeError('Failed to fetch'));
    await confirmRemoval(isOnline);

    expect(
      await screen.findByText('Не вдалося забрати доступ. Спробуйте ще раз.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('taras_v')).toBeInTheDocument();
  });
});
