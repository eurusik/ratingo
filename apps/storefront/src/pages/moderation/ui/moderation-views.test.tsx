import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { beginModeratorGuide } from '@/entities/team-role';
import { openSearch } from '@/features/search';
import { openModeratorHelp } from '@/features/welcome-moderator';
import { moderationApi, usersApi, type RevisionDetails, type RevisionReason } from '@/shared/api';
import { openAuth } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import {
  POSTER_CHANGE,
  UNKNOWN_FIELD,
  revision,
  revisionDetails,
  revisionPicture,
} from '../model/revision.fixture';
import { ChangeView } from './change-view';
import { ChangesView } from './changes-view';
import { TitleChangesView } from './title-changes-view';

const searchParams = { current: new URLSearchParams() };
jest.mock('next/navigation', () => ({
  usePathname: () => '/moderation',
  useSearchParams: () => searchParams.current,
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/features/search', () => ({ openSearch: jest.fn() }));
jest.mock('@/features/welcome-moderator', () => ({
  openModeratorHelp: jest.fn(),
  ModeratorWelcomeDialog: { preload: () => Promise.resolve() },
}));
jest.mock('@/shared/auth', () => ({
  ...jest.requireActual('@/shared/auth'),
  openAuth: jest.fn(),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { listRevisions: jest.fn(), getRevision: jest.fn(), revert: jest.fn() },
  usersApi: { getCard: jest.fn() },
}));

const refreshUser = jest.fn();
const signedInAs = (viewer: {
  isAdmin?: boolean;
  canModerate?: boolean;
  isAuthenticated?: boolean;
  isLoading?: boolean;
}) =>
  jest.mocked(useAuth).mockReturnValue({
    isAdmin: false,
    canModerate: false,
    refreshUser,
    user: { id: 'nadia' },
    isAuthenticated: true,
    isLoading: false,
    ...viewer,
  } as never);

function renderView(view: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>
  );
  return render(view, { wrapper });
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  signedInAs({ canModerate: true });
  refreshUser.mockResolvedValue(undefined);
});

afterEach(() => {
  searchParams.current = new URLSearchParams();
  onlineManager.setOnline(true);
  act(() => toast.clear());
  jest.resetAllMocks();
});

describe('who sees moderation', () => {
  it('asks a guest to sign in and loads nothing', () => {
    signedInAs({ isAuthenticated: false });
    renderView(<ChangesView />);

    press('Увійти');
    expect(openAuth).toHaveBeenCalledWith({ mode: 'login' });
    expect(moderationApi.listRevisions).not.toHaveBeenCalled();
  });

  it('tells a viewer that the section is for the team and loads nothing', async () => {
    signedInAs({});
    renderView(<ChangeView revisionId="change-1" />);

    expect(await screen.findByRole('link', { name: 'На головну' })).toHaveAttribute('href', '/');
    expect(moderationApi.getRevision).not.toHaveBeenCalled();
    expect(refreshUser).toHaveBeenCalledTimes(1);
  });

  it('asks about the role again before refusing somebody who has just got it', async () => {
    signedInAs({});
    refreshUser.mockReturnValue(new Promise(() => {}));
    jest.mocked(moderationApi.listRevisions).mockResolvedValue({ data: [], nextCursor: null });
    const { rerender } = renderView(<ChangesView />);
    expect(screen.queryByText('Цей розділ бачить лише команда')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Як це працює' })).not.toBeInTheDocument();

    signedInAs({ canModerate: true });
    rerender(<ChangesView />);

    expect(await screen.findByText('Змін ще немає')).toBeInTheDocument();
  });
});

describe('help for a new moderator', () => {
  beforeEach(() => {
    jest.mocked(moderationApi.listRevisions).mockResolvedValue({ data: [], nextCursor: null });
  });

  it('shows where to start until it is hidden', async () => {
    beginModeratorGuide('nadia');
    renderView(<ChangesView />);

    expect(screen.getByRole('region', { name: 'З чого почати' })).toBeInTheDocument();
    press('Знайти фільм або серіал');
    expect(openSearch).toHaveBeenCalled();

    press('Сховати');
    expect(screen.queryByRole('region', { name: 'З чого почати' })).not.toBeInTheDocument();
    await screen.findByText('Змін ще немає');
  });

  it('keeps the place of the card while the person is still loading', () => {
    beginModeratorGuide('nadia');
    signedInAs({ isLoading: true, isAuthenticated: false });
    renderView(<ChangesView />);

    expect(screen.getByRole('region', { name: 'З чого почати' })).toBeInTheDocument();
  });

  it('shows no card to a moderator who did not begin the guide', async () => {
    beginModeratorGuide('another');
    renderView(<ChangesView />);

    await screen.findByText('Змін ще немає');
    expect(screen.queryByRole('region', { name: 'З чого почати' })).not.toBeInTheDocument();
  });

  it('opens the guide again from the header', async () => {
    renderView(<ChangesView />);

    press('Як це працює');
    expect(openModeratorHelp).toHaveBeenCalled();
    await screen.findByText('Змін ще немає');
  });
});

describe('ChangesView', () => {
  const page = (...ids: string[]) => ({
    data: ids.map((id) => revision({ id })),
    nextCursor: null,
  });

  it('lists what changed, who did it and what was returned', async () => {
    jest.mocked(moderationApi.listRevisions).mockResolvedValue({
      data: [revision(), revision({ id: 'change-2', isReverted: true })],
      nextCursor: null,
    });
    renderView(<ChangesView />);

    const [first, second] = await screen.findAllByRole('link', { name: /Тихий берег/ });
    expect(first).toHaveAttribute('href', '/moderation/changes/change-1');
    expect(first).toHaveTextContent('Назва: Pilot → Пілот');
    expect(first).not.toHaveTextContent('Повернуто');
    expect(second).toHaveTextContent('Повернуто');
  });

  it('opens with the changes of the person picked in the team', async () => {
    searchParams.current = new URLSearchParams({ search: 'taras_v' });
    jest.mocked(moderationApi.listRevisions).mockResolvedValue(page('change-1'));
    renderView(<ChangesView />);

    expect(screen.getByRole('searchbox')).toHaveValue('taras_v');
    await screen.findByRole('link', { name: /Тихий берег/ });
    expect(moderationApi.listRevisions).toHaveBeenCalledTimes(1);
    expect(moderationApi.listRevisions).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'taras_v' }),
      expect.anything(),
    );
  });

  it('shows the next picked person after the search was cleared', async () => {
    const replaceState = jest.spyOn(window.history, 'replaceState').mockImplementation(() => {
      searchParams.current = new URLSearchParams();
    });
    const pick = (search: string) => {
      searchParams.current = new URLSearchParams({ search });
    };
    pick('taras_v');
    jest.mocked(moderationApi.listRevisions).mockResolvedValue(page('change-1'));
    const { rerender } = renderView(<ChangesView />);
    const searchbox = () => screen.getByRole('searchbox');

    fireEvent.change(searchbox(), { target: { value: '' } });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/moderation');
    rerender(<ChangesView />);
    expect(searchbox()).toHaveValue('');

    pick('taras_v');
    rerender(<ChangesView />);
    expect(searchbox()).toHaveValue('taras_v');
    replaceState.mockRestore();
  });

  describe('the card of the person who made the change', () => {
    const card = () => screen.findByText('У Ratingo з березня 2026', undefined, { timeout: 5_000 });

    beforeEach(() => {
      jest.spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: query.includes('hover: hover'),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
          }) as unknown as MediaQueryList,
      );
      jest.mocked(usersApi.getCard).mockResolvedValue({
        id: 'oksana',
        username: 'oksana',
        avatarUrl: null,
        joinedAt: '2026-03-01T00:00:00.000Z',
        tracked: null,
        progressHere: null,
      });
    });
    afterEach(() => jest.restoreAllMocks());

    const pointAt = (target: Element) => {
      const event = new MouseEvent('pointerover', { bubbles: true });
      Object.assign(event, { pointerType: 'mouse' });
      fireEvent(target, event);
    };

    it('opens under the mouse next to the row, outside of its link', async () => {
      jest.mocked(moderationApi.listRevisions).mockResolvedValue(page('change-1'));
      renderView(<ChangesView />);

      pointAt(await screen.findByText('oksana'));

      expect(await card()).toBeInTheDocument();
      expect(usersApi.getCard).toHaveBeenCalledWith('oksana', 'show');
    });

    it('opens from the page of the change', async () => {
      jest.mocked(moderationApi.getRevision).mockResolvedValue(revisionDetails());
      renderView(<ChangeView revisionId="change-1" />);

      fireEvent.click(await screen.findByRole('button', { name: 'Профіль oksana' }));

      expect(await card()).toBeInTheDocument();
    });

    it('does not open for a text that the site changed itself', async () => {
      jest.mocked(moderationApi.listRevisions).mockResolvedValue({
        data: [revision({ actor: null, origin: 'relocate' })],
        nextCursor: null,
      });
      renderView(<ChangesView />);

      pointAt(await screen.findByText('Сайт'));
      await act(() => new Promise((resolve) => setTimeout(resolve, 600)));

      expect(usersApi.getCard).not.toHaveBeenCalled();
    });
  });

  it('loads the next page after the last change of the first one', async () => {
    jest
      .mocked(moderationApi.listRevisions)
      .mockResolvedValueOnce({ ...page('change-1'), nextCursor: 'change-1' })
      .mockResolvedValueOnce(page('change-2'));
    renderView(<ChangesView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Показати ще' }));

    await waitFor(() =>
      expect(screen.getAllByRole('link', { name: /Тихий берег/ })).toHaveLength(2),
    );
    expect(moderationApi.listRevisions).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: 'change-1' }),
      expect.anything(),
    );
  });

  it('says what an empty filter and an empty search mean', async () => {
    jest.mocked(moderationApi.listRevisions).mockResolvedValue(page());
    renderView(<ChangesView />);
    expect(await screen.findByText('Змін ще немає')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Повернуті' }));
    expect(await screen.findByText('Нічого не повертали')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'щось' } });
    expect(await screen.findByText('Нічого не знайшли')).toBeInTheDocument();
    expect(moderationApi.listRevisions).toHaveBeenLastCalledWith(
      expect.objectContaining({ filter: 'reverted', search: 'щось' }),
      expect.anything(),
    );
  });

  it('offers to try again when the list did not load', async () => {
    jest.mocked(moderationApi.listRevisions).mockRejectedValueOnce(new Error('offline'));
    renderView(<ChangesView />);
    expect(await screen.findByText('Не вдалося завантажити зміни')).toBeInTheDocument();

    jest.mocked(moderationApi.listRevisions).mockResolvedValue(page('change-1'));
    press('Спробувати ще раз');
    expect(await screen.findByRole('link', { name: /Тихий берег/ })).toBeInTheDocument();
  });
});

describe('TitleChangesView', () => {
  const listRevisions = () => jest.mocked(moderationApi.listRevisions);

  it('shows only the changes of the title it was opened from', async () => {
    listRevisions()
      .mockResolvedValueOnce({ data: [revision()], nextCursor: 'change-1' })
      .mockResolvedValueOnce({ data: [revision({ id: 'change-2' })], nextCursor: null });
    renderView(<TitleChangesView mediaItemId="quiet-shore" />);

    expect(screen.getByRole('heading', { name: 'Зміни' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Тихий берег/ })).toHaveAttribute(
      'href',
      '/moderation/changes/change-1',
    );
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

    press('Показати ще');
    await waitFor(() =>
      expect(screen.getAllByRole('link', { name: /Тихий берег/ })).toHaveLength(2),
    );
    expect(listRevisions()).toHaveBeenLastCalledWith(
      { filter: 'all', mediaItemId: 'quiet-shore', cursor: 'change-1' },
      expect.anything(),
    );
  });

  it('says that nothing has been changed yet', async () => {
    listRevisions().mockResolvedValue({ data: [], nextCursor: null });
    renderView(<TitleChangesView mediaItemId="quiet-shore" />);

    expect(await screen.findByText('Тут ще нічого не міняли')).toBeInTheDocument();
  });

  it('never shows the changes of the previous title while the next ones load', async () => {
    listRevisions().mockResolvedValueOnce({ data: [revision()], nextCursor: null });
    const { rerender } = renderView(<TitleChangesView mediaItemId="quiet-shore" />);
    await screen.findByRole('link', { name: /Тихий берег/ });

    listRevisions().mockReturnValue(new Promise(() => {}));
    rerender(<TitleChangesView mediaItemId="another" />);

    expect(screen.queryByRole('link', { name: /Тихий берег/ })).not.toBeInTheDocument();
  });

  it('tells a viewer that the section is for the team and loads nothing', async () => {
    signedInAs({});
    renderView(<TitleChangesView mediaItemId="quiet-shore" />);

    expect(await screen.findByText('Цей розділ бачить лише команда')).toBeInTheDocument();
    expect(listRevisions()).not.toHaveBeenCalled();
  });
});

describe('a moderator who has lost the role', () => {
  const REFUSED = new ApiError('MODERATION_ACCESS_REQUIRED', 403, 'Only moderators can do this');

  it('asks who the person is now when the list is refused', async () => {
    jest.mocked(moderationApi.listRevisions).mockRejectedValue(REFUSED);
    renderView(<ChangesView />);

    await waitFor(() => expect(refreshUser).toHaveBeenCalled());
  });

  it('says why the old text was not returned', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(moderationApi.getRevision).mockResolvedValue(revisionDetails());
    jest.mocked(moderationApi.revert).mockRejectedValue(REFUSED);
    renderView(<ChangeView revisionId="change-1" />);
    await screen.findByRole('heading', { name: 'Тихий берег' });
    press('Повернути як було');

    expect(await screen.findByText('Ви більше не модератор')).toBeInTheDocument();
    expect(refreshUser).toHaveBeenCalledTimes(1);
  });
});

describe('ChangeView', () => {
  const openChange = async (changes: Partial<RevisionDetails> = {}) => {
    jest.mocked(moderationApi.getRevision).mockResolvedValue(revisionDetails(changes));
    renderView(<ChangeView revisionId="change-1" />);
    await screen.findByRole('heading', { name: 'Тихий берег' });
  };
  const later = revision({ id: 'change-2', textBefore: 'Пілот', textAfter: 'Перша серія' });

  it('shows the text before and after and where to see it', async () => {
    await openChange();

    expect(screen.getByText('Було, з джерела').parentElement).toHaveTextContent('Pilot');
    expect(screen.getByText('Стало').parentElement).toHaveTextContent('Пілот');
    expect(screen.getByRole('link', { name: 'Відкрити на сайті' })).toHaveAttribute(
      'href',
      '/shows/quiet-shore?season=1',
    );
  });

  it('asks to reload the page instead of showing a change that it does not know', async () => {
    await openChange({ ...UNKNOWN_FIELD, textBefore: '/own/a.jpg', textAfter: null });

    expect(screen.getByText(/оновіть сторінку/)).toBeInTheDocument();
    expect(screen.queryByText('/own/a.jpg')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Опис' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Оновити' })).toBeInTheDocument();
  });

  it('leaves out a reason that it has no words for', async () => {
    const code = 'from_the_future' as RevisionReason['code'];
    await openChange({ reason: { code, note: null } });

    expect(screen.queryByText('Причина')).not.toBeInTheDocument();
    expect(screen.queryByText(/from_the_future/)).not.toBeInTheDocument();
  });

  it('returns the old text at once when nothing depends on it', async () => {
    await openChange();
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    press('Повернути як було');

    expect(await screen.findByText('Повернули, як було')).toBeInTheDocument();
    expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 1 });
    expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
  });

  it('shows newer changes before it removes them', async () => {
    await openChange({ headSeq: 2, laterChanges: [later] });
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    press('Повернути як було');

    const dialog = await screen.findByRole('dialog', { name: 'Після цієї зміни була ще одна' });
    expect(within(dialog).getByText('Перша серія')).toBeInTheDocument();
    expect(moderationApi.revert).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Повернути' }));

    await waitFor(() =>
      expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 2 }),
    );
    expect(await screen.findByText('Повернули, як було')).toBeInTheDocument();
  });

  it('counts several newer changes', async () => {
    await openChange({ headSeq: 3, laterChanges: [later, { ...later, id: 'change-3' }] });
    press('Повернути як було');

    expect(
      await screen.findByRole('dialog', { name: 'Після цієї зміни є новіші: 2' }),
    ).toBeInTheDocument();
  });

  it('asks for a reason before it returns the change of another person', async () => {
    await openChange({ needsReason: true });
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    press('Повернути як було');
    const dialog = await screen.findByRole('dialog', { name: 'Повернути стару назву?' });
    const confirm = within(dialog).getByRole('button', { name: 'Повернути' });

    fireEvent.click(confirm);
    expect(await within(dialog).findByText('Виберіть причину')).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Є офіційний переклад' })).toHaveFocus();

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Інша причина' }));
    fireEvent.click(confirm);
    const note = await within(dialog).findByRole('textbox', { name: 'Що не так' });
    expect(note).toHaveFocus();
    expect(moderationApi.revert).not.toHaveBeenCalled();

    fireEvent.change(note, { target: { value: '  Ідеться про інше  ' } });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(moderationApi.revert).toHaveBeenCalledWith('change-1', {
        expectedHeadSeq: 1,
        reason: { code: 'other', note: 'Ідеться про інше' },
      }),
    );
  });

  it('loads the change again when the text has moved on', async () => {
    await openChange();
    jest.mocked(moderationApi.revert).mockRejectedValue(new ApiError('HISTORY_CHANGED', 409, ''));
    press('Повернути як було');

    expect(await screen.findByText('Це щойно змінили. Перевірте ще раз.')).toBeInTheDocument();
    await waitFor(() => expect(moderationApi.getRevision).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'Повернути як було' })).toBeInTheDocument();
  });

  it.each([true, false])('keeps the button when returning failed, online: %s', async (isOnline) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await openChange();
    jest.mocked(moderationApi.revert).mockRejectedValue(new TypeError('Failed to fetch'));
    act(() => onlineManager.setOnline(isOnline));
    press('Повернути як було');

    expect(await screen.findByText('Не вдалося повернути. Спробуйте ще раз.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повернути як було' })).toBeEnabled();
  });

  it('offers no way back for a change that was already returned', async () => {
    await openChange({ isReverted: true, canRevert: false });

    expect(screen.getByText('Цю зміну вже повернули')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
  });

  describe('of a picture', () => {
    const HERS = {
      ...POSTER_CHANGE,
      restoredPicture: POSTER_CHANGE.pictureBefore,
      allowedReasons: ['low_quality', 'other'],
    } satisfies Partial<RevisionDetails>;

    it('shows both posters and the language of the new one', async () => {
      await openChange(HERS);

      expect(screen.getByRole('heading', { name: 'Постер' })).toBeInTheDocument();
      expect(screen.getByText('Було, з джерела')).toBeInTheDocument();
      expect(screen.getByText('Українська')).toBeInTheDocument();
      expect(screen.queryByText(/який зараз на TMDB/)).not.toBeInTheDocument();
    });

    it.each([
      [revisionPicture('/other.jpg'), 'Повернемо постер, який зараз на TMDB.'],
      [null, 'На TMDB постера вже немає, тож він просто зникне.'],
    ])('warns when something else than the old poster returns', async (restoredPicture, note) => {
      await openChange({ ...HERS, restoredPicture });

      expect(screen.getByText(note)).toBeInTheDocument();
    });

    it('shows what returns and offers only the reasons that fit a picture', async () => {
      await openChange({ ...HERS, needsReason: true });
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Повернути старий постер?' }),
      );

      expect(dialog.getByText('Повернемо')).toBeInTheDocument();
      expect(dialog.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual([
        'low_quality',
        'other',
      ]);
    });

    it('lists the newer posters that go away', async () => {
      const later = revision({
        ...POSTER_CHANGE,
        id: 'change-2',
        pictureAfter: revisionPicture('/newest.jpg', 'de'),
      });
      await openChange({ ...HERS, laterChanges: [later] });
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Після цієї зміни була ще одна' }),
      );

      expect(dialog.getByText(/повернути старий постер, новіші/)).toBeInTheDocument();
      expect(dialog.getByText('Німецька')).toBeInTheDocument();
    });
  });

  it('says that there is no such change', async () => {
    jest
      .mocked(moderationApi.getRevision)
      .mockRejectedValue(new ApiError('RESOURCE_NOT_FOUND', 404, 'Not found'));
    renderView(<ChangeView revisionId="unknown" />);

    expect(await screen.findByText('Такої зміни немає')).toBeInTheDocument();
  });
});
