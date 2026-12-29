import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { moderationApi, type TeamMember } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { TeamView } from './team-view';

jest.mock('next/navigation', () => ({
  usePathname: () => '/moderation/team',
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { getTeam: jest.fn(), addModerator: jest.fn(), removeModerator: jest.fn() },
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

const REMOVE_TARAS = 'Прибрати taras_v з модераторів';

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

async function openForm() {
  renderTeam();
  await screen.findByText('owner');
  fireEvent.click(screen.getAllByRole('button', { name: 'Додати модератора' })[0]);
  return screen.findByRole('textbox', { name: 'Імʼя користувача' });
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Додати' }));

beforeEach(() => signedInAs({ isAdmin: true }));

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
    expect(within(admin).queryByRole('button', { name: /Прибрати/ })).not.toBeInTheDocument();
  });

  it('gives a moderator the list without the controls', async () => {
    signedInAs({ isAdmin: false });
    teamIs(ADMIN, member());
    renderTeam();

    expect(await screen.findByText('taras_v')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Додати модератора' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: REMOVE_TARAS })).not.toBeInTheDocument();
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
  it('finds the person by the name typed with @ and shows them in the team', async () => {
    teamIs(ADMIN);
    jest.mocked(moderationApi.addModerator).mockResolvedValue({ members: [ADMIN, member()] });
    fireEvent.change(await openForm(), { target: { value: ' @taras_v ' } });
    submit();

    expect(await screen.findByText('Модератора додано')).toBeInTheDocument();
    expect(moderationApi.addModerator).toHaveBeenCalledWith('taras_v');
    expect(screen.getByText('taras_v')).toBeInTheDocument();
  });

  it('says at once that nobody was added without a connection', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    teamIs(ADMIN);
    jest.mocked(moderationApi.addModerator).mockRejectedValue(new TypeError('Failed to fetch'));
    fireEvent.change(await openForm(), { target: { value: 'taras_v' } });
    act(() => onlineManager.setOnline(false));
    submit();

    expect(await screen.findByText('Не вдалося додати. Спробуйте ще раз.')).toBeInTheDocument();
  });

  it('is not a sign-in field, so the phone offers no saved password over it', async () => {
    teamIs(ADMIN);

    expect(await openForm()).not.toHaveAttribute('name', 'username');
  });

  it('asks for a name before sending anything', async () => {
    teamIs(ADMIN);
    fireEvent.change(await openForm(), { target: { value: ' @ ' } });
    submit();

    expect(await screen.findByText('Введіть імʼя користувача')).toBeInTheDocument();
    expect(moderationApi.addModerator).not.toHaveBeenCalled();
  });

  it.each([
    ['RESOURCE_NOT_FOUND', 404, 'Такого користувача немає'],
    ['RESOURCE_CONFLICT', 409, 'Це адмін, у нього вже є доступ'],
    ['INTERNAL_ERROR', 500, 'Не вдалося додати. Спробуйте ще раз.'],
  ])('explains %s next to the name and keeps it', async (code, status, message) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    teamIs(ADMIN);
    jest.mocked(moderationApi.addModerator).mockRejectedValue(new ApiError(code, status, code));
    const field = await openForm();
    fireEvent.change(field, { target: { value: 'somebody' } });
    submit();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(field).toHaveValue('somebody');
  });
});

describe('taking the access back', () => {
  async function confirmRemoval(isOnline = true) {
    teamIs(ADMIN, member());
    renderTeam();
    fireEvent.click(await screen.findByRole('button', { name: REMOVE_TARAS }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('taras_v більше не зможе правити назви й описи');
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
