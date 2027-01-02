import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { completeFirstFix, useGuideStep } from '@/entities/team-role';
import { moderationApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { closeWelcomeDialog, openModeratorHelp } from '../model/welcome-dialog-state';
import { ModeratorWelcome } from './moderator-welcome';

const mockRouter = { push: jest.fn(), replace: jest.fn() };
let mockPathname = '/';
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => mockRouter,
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { markWelcomeSeen: jest.fn() },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  navigateForward: (navigate: () => void) => {
    navigate();
    return Promise.resolve();
  },
}));

const GREETING = 'Вітаємо в команді!';
const SHOW_START = 'Показати, з чого почати';

const NEWS = 'Нове в модерації';
const GOT_IT = 'Зрозуміло';

const refreshUser = jest.fn();
const signedInAs = (id: string, welcome: { grantedBy: string | null } | null, canModerate = true) =>
  jest.mocked(useAuth).mockReturnValue({
    user: { id, role: 'user', moderation: { role: canModerate ? 'moderator' : null, welcome } },
    isLoading: false,
    canModerate,
    refreshUser,
  } as never);

const signedInWithNews = (welcome: { grantedBy: string } | null = null) =>
  jest.mocked(useAuth).mockReturnValue({
    user: { id: 'oksana', role: 'user', moderation: { role: 'moderator', welcome, hasNews: true } },
    isLoading: false,
    canModerate: true,
    refreshUser,
  } as never);

function GuideProbe() {
  return useGuideStep('start') ? <p>Картка є</p> : null;
}

function renderWelcome() {
  const queryClient = new QueryClient();
  const view = () => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <ModeratorWelcome />
        <GuideProbe />
      </I18nProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(view());
  return { update: () => rerender(view()) };
}

const findGreeting = () => screen.findByRole('dialog', { name: GREETING }, { timeout: 4000 });
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const expectClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('ModeratorWelcome', () => {
  beforeEach(() => {
    mockPathname = '/moderation';
    refreshUser.mockResolvedValue(undefined);
    jest.mocked(moderationApi.markWelcomeSeen).mockResolvedValue(undefined);
    window.scrollTo = jest.fn();
    completeFirstFix('oksana');
  });

  afterEach(() => {
    act(() => closeWelcomeDialog());
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('greets a new moderator and says who gave the role', async () => {
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    renderWelcome();

    expect(await findGreeting()).toHaveTextContent('nadia_v додає вас у модератори Ratingo');
  });

  it('gives focus to the window, not to a button in it', async () => {
    signedInAs('oksana', { grantedBy: 'olia' });
    renderWelcome();
    const greeting = await findGreeting();
    await waitFor(() => expect(greeting).toHaveFocus());
  });

  it('greets without a name when the account of the admin is gone', async () => {
    signedInAs('oksana', { grantedBy: null });
    renderWelcome();

    expect(await findGreeting()).toHaveTextContent('Ви тепер модератор Ratingo');
  });

  it.each([
    ['a moderator who has seen it', '/', null],
    ['a new moderator on the page of a title', '/shows/the-bear', { grantedBy: 'nadia_v' }],
  ])('does not interrupt %s', async (_who, pathname, welcome) => {
    mockPathname = pathname;
    signedInAs('oksana', welcome);
    renderWelcome();

    await wait(1900);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is saved as seen when closed, and the guide begins', async () => {
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    renderWelcome();
    await findGreeting();

    press('Закрити');

    await expectClosed();
    expect(moderationApi.markWelcomeSeen).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(refreshUser).toHaveBeenCalled());
    expect(screen.getByText('Картка є')).toBeInTheDocument();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('does not come back in this visit when saving fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(moderationApi.markWelcomeSeen).mockRejectedValue(new Error('offline'));
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    renderWelcome();
    await findGreeting();
    press('Закрити');

    await expectClosed();
    await wait(900);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('welcome was seen'),
      expect.anything(),
    );
  });

  it('greets again when the role was taken away and given back', async () => {
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    const { update } = renderWelcome();
    await findGreeting();
    press('Закрити');
    await expectClosed();

    signedInAs('oksana', null, false);
    update();
    signedInAs('oksana', { grantedBy: 'eurusik' });
    update();

    expect(await findGreeting()).toHaveTextContent('eurusik додає вас');
  });

  it('leads from another page to moderation', async () => {
    mockPathname = '/';
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    renderWelcome();
    await findGreeting();

    press(SHOW_START);

    await expectClosed();
    expect(mockRouter.push).toHaveBeenCalledWith('/moderation');
    expect(moderationApi.markWelcomeSeen).toHaveBeenCalledTimes(1);
  });

  it('stays on moderation and shows the card there', async () => {
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    renderWelcome();
    await findGreeting();

    press(SHOW_START);

    await expectClosed();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(window.scrollTo).toHaveBeenCalled();
    expect(screen.getByText('Картка є')).toBeInTheDocument();
  });

  it('opens again as help and saves nothing', async () => {
    mockPathname = '/moderation/team';
    signedInAs('oksana', null);
    renderWelcome();
    act(() => openModeratorHelp());
    expect(await screen.findByRole('dialog', { name: 'Що може модератор' })).toBeInTheDocument();

    press(SHOW_START);

    await expectClosed();
    expect(mockRouter.replace).toHaveBeenCalledWith('/moderation');
    expect(moderationApi.markWelcomeSeen).not.toHaveBeenCalled();
    expect(screen.getByText('Картка є')).toBeInTheDocument();
    expect(completeFirstFix('oksana')).toBe(false);
  });

  it('does not greet right after the help when the person opened the help first', async () => {
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    renderWelcome();
    act(() => openModeratorHelp());
    await screen.findByRole('dialog', { name: 'Що може модератор' });

    press('Закрити');

    await expectClosed();
    expect(moderationApi.markWelcomeSeen).toHaveBeenCalledTimes(1);
    await wait(900);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes when the role is taken away while it is open', async () => {
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    const { update } = renderWelcome();
    await findGreeting();

    signedInAs('oksana', null, false);
    update();

    await expectClosed();
  });

  it('waits until another window closes', async () => {
    const other = document.createElement('div');
    other.setAttribute('role', 'dialog');
    document.body.append(other);
    signedInAs('oksana', { grantedBy: 'nadia_v' });
    renderWelcome();

    await wait(900);
    expect(screen.queryByText(GREETING)).not.toBeInTheDocument();
    act(() => other.remove());

    expect(await findGreeting()).toBeInTheDocument();
  });

  describe('the news', () => {
    const findNews = () => screen.findByRole('dialog', { name: NEWS }, { timeout: 4000 });

    it('names what a moderator can do now', async () => {
      signedInWithNews();
      renderWelcome();

      const news = await findNews();
      expect(news).toHaveTextContent('Дати й деталі');
      expect(news).toHaveTextContent('Свій фон для телефону');
      expect(news).toHaveTextContent('Кадри на сторінці');
    });

    it('is saved as seen when closed and does not begin the guide of a newcomer', async () => {
      signedInWithNews();
      renderWelcome();
      await findNews();

      press('Закрити');

      await expectClosed();
      expect(moderationApi.markWelcomeSeen).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Картка є')).not.toBeInTheDocument();
      await wait(900);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('closes in place when it is clear', async () => {
      mockPathname = '/my';
      signedInWithNews();
      renderWelcome();
      await findNews();

      press(GOT_IT);

      await expectClosed();
      expect(mockRouter.push).not.toHaveBeenCalled();
      expect(moderationApi.markWelcomeSeen).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Картка є')).not.toBeInTheDocument();
    });

    it('gives way to the welcome, so a newcomer sees one window', async () => {
      signedInWithNews({ grantedBy: 'nadia_v' });
      renderWelcome();

      expect(await findGreeting()).toBeInTheDocument();
      expect(screen.queryByText(NEWS)).not.toBeInTheDocument();
      press('Закрити');
      await expectClosed();
      await wait(900);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
