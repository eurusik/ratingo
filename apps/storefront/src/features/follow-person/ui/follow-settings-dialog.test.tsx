import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { peopleApi, type NotifyGroups, type PersonGroupSummary } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { FollowSettingsDialog } from './follow-settings-dialog';

jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: {
    getFollowedIds: jest.fn(),
    getFollow: jest.fn(),
    listFollowed: jest.fn(),
    follow: jest.fn(),
    unfollow: jest.fn(),
  },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  track: jest.fn(),
}));
jest.mock('@heroui/react', () => ({
  ...jest.requireActual('@heroui/react'),
  toast: Object.assign(
    jest.fn(() => 'toast-id'),
    { danger: jest.fn(), close: jest.fn() },
  ),
}));

const uk = getDictionary('uk');
const VILLENEUVE = { tmdbId: 137427, name: 'Дені Вільнев', profileUrl: null };
const GROUPS: PersonGroupSummary[] = [
  { group: 'acting', total: 4, movies: 4, shows: 0, upcoming: 0 },
  { group: 'writing', total: 10, movies: 10, shows: 0, upcoming: 1 },
  { group: 'directing', total: 25, movies: 23, shows: 2, upcoming: 2 },
];

const FOLLOWED_AT = new Date(new Date().getFullYear(), 11, 1, 12).toISOString();

function serverFollows(notifyGroups: NotifyGroups) {
  jest
    .mocked(peopleApi.getFollow)
    .mockResolvedValue({ tmdbId: 137427, followedAt: FOLLOWED_AT, notifyGroups });
}

function mockViewport({ isDesktop }: { isDesktop: boolean }) {
  jest.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: isDesktop && query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

function renderDialog(onOpenChange = jest.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  render(
    <FollowSettingsDialog
      person={VILLENEUVE}
      groups={GROUPS}
      defaultGroup="directing"
      isOpen
      onOpenChange={onOpenChange}
    />,
    { wrapper },
  );
  return screen.findByRole('dialog', { name: 'Дені Вільнев' });
}

async function loadedSwitch(dialog: HTMLElement, name: string) {
  const roleSwitch = await within(dialog).findByRole('switch', { name });
  await waitFor(() => expect(roleSwitch).toBeEnabled());
  return roleSwitch;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockViewport({ isDesktop: false });
  jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
  jest.mocked(peopleApi.unfollow).mockResolvedValue({ isFollowing: false });
  jest.mocked(peopleApi.follow).mockImplementation(async (_tmdbId, notifyGroups = null) => {
    serverFollows(notifyGroups);
    return { isFollowing: true, notifyGroups };
  });
});

afterEach(() => jest.restoreAllMocks());

describe('FollowSettingsDialog', () => {
  it('lists the roles the person has, the default one first, with counts', async () => {
    serverFollows(null);

    const dialog = await renderDialog();

    expect(await within(dialog).findByText('Стежите з 1 грудня')).toBeInTheDocument();
    expect(within(dialog).getByText(uk.followPerson.notifyAbout)).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Режисура25 робіт · 2 скоро', 'Сценарії10 робіт · 1 скоро', 'Акторські ролі4 ролі']);
    expect(within(dialog).queryByRole('switch', { name: uk.person.groups.creator })).toBeNull();
  });

  it('locks the roles and «Не стежити» with a retry when the follow cannot be read', async () => {
    jest.mocked(peopleApi.getFollow).mockRejectedValue(new Error('offline'));
    const dialog = await renderDialog();

    const retry = await within(dialog).findByRole('button', { name: uk.common.retry });
    expect(within(dialog).getByText(uk.followPerson.loadFailed)).toBeInTheDocument();
    expect(within(dialog).queryByText(uk.followPerson.notifyAbout)).toBeNull();
    expect(within(dialog).queryAllByRole('switch')).toEqual([]);
    expect(within(dialog).getByRole('button', { name: uk.followPerson.unfollow })).toBeDisabled();

    serverFollows(['directing']);
    fireEvent.click(retry);

    expect(await within(dialog).findByRole('switch', { name: 'Режисура' })).toBeChecked();
    expect(within(dialog).queryByText(uk.followPerson.loadFailed)).toBeNull();
    expect(within(dialog).getByRole('button', { name: uk.followPerson.unfollow })).toBeEnabled();
  });

  it('shows skeleton rows, one per role, until the follow arrives', async () => {
    let answer: () => void = () => {};
    jest.mocked(peopleApi.getFollow).mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve({ tmdbId: 137427, followedAt: FOLLOWED_AT, notifyGroups: null });
      }),
    );
    const dialog = await renderDialog();

    const status = within(dialog).getByRole('status');
    expect(status).toHaveTextContent(uk.common.loading);
    expect(status.querySelectorAll('li')).toHaveLength(GROUPS.length);
    expect(within(dialog).queryAllByRole('switch')).toEqual([]);
    expect(within(dialog).getByRole('button', { name: uk.followPerson.unfollow })).toBeDisabled();

    await act(async () => answer());

    expect(await within(dialog).findAllByRole('switch')).toHaveLength(GROUPS.length);
    expect(within(dialog).queryByRole('status')).toBeNull();
  });

  it('keeps loading without a retry when the person is no longer followed', async () => {
    jest.mocked(peopleApi.getFollow).mockResolvedValue(null);
    const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    const dialog = await renderDialog();

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['my-people', 'ids'] }),
    );
    expect(within(dialog).queryByText(uk.followPerson.loadFailed)).toBeNull();
    expect(within(dialog).queryByRole('button', { name: uk.common.retry })).toBeNull();
    expect(within(dialog).getByRole('status')).toBeInTheDocument();
    expect(within(dialog).queryAllByRole('switch')).toEqual([]);
    expect(within(dialog).getByRole('button', { name: uk.followPerson.unfollow })).toBeDisabled();
  });

  it('does not reload the followed people after a role change', async () => {
    serverFollows(null);
    const dialog = await renderDialog();
    const acting = await loadedSwitch(dialog, 'Акторські ролі');
    const readsBefore = jest.mocked(peopleApi.getFollow).mock.calls.length;

    fireEvent.click(acting);

    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalled());
    await waitFor(() => expect(acting).not.toBeChecked());
    expect(peopleApi.listFollowed).not.toHaveBeenCalled();
    expect(jest.mocked(peopleApi.getFollow).mock.calls.length).toBe(readsBefore);
  });

  it('saves a role change at once and keeps the others', async () => {
    serverFollows(null);
    const dialog = await renderDialog();
    const acting = await loadedSwitch(dialog, 'Акторські ролі');

    fireEvent.click(acting);

    await waitFor(() => expect(acting).not.toBeChecked());
    await waitFor(() =>
      expect(peopleApi.follow).toHaveBeenCalledWith(137427, ['directing', 'writing']),
    );
  });

  it('asks for every role again once all of them are on', async () => {
    serverFollows(['directing', 'writing']);
    const dialog = await renderDialog();
    const acting = await loadedSwitch(dialog, 'Акторські ролі');

    fireEvent.click(acting);

    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalledWith(137427, null));
  });

  it('does not let the last role be turned off', async () => {
    serverFollows(['directing']);
    const dialog = await renderDialog();
    await loadedSwitch(dialog, 'Сценарії');

    expect(within(dialog).getByRole('switch', { name: 'Режисура' })).toBeChecked();
    expect(within(dialog).getByRole('switch', { name: 'Режисура' })).toBeDisabled();
    expect(within(dialog).getByRole('switch', { name: 'Режисура' })).toHaveAccessibleDescription(
      `25 робіт · 2 скоро ${uk.followPerson.lastRole}`,
    );
    expect(within(dialog).getByRole('switch', { name: 'Сценарії' })).not.toBeChecked();
    expect(within(dialog).getByRole('switch', { name: 'Сценарії' })).toHaveAccessibleDescription(
      '10 робіт · 1 скоро',
    );
  });

  it('puts the role back when saving it fails', async () => {
    serverFollows(null);
    jest.mocked(peopleApi.follow).mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const dialog = await renderDialog();
    const writing = await loadedSwitch(dialog, 'Сценарії');

    fireEvent.click(writing);

    await waitFor(() => expect(toast.danger).toHaveBeenCalledWith(uk.followPerson.failed));
    await waitFor(() => expect(writing).toBeChecked());
  });

  it('keeps the later role change when an earlier one fails while it waits', async () => {
    serverFollows(null);
    let failFirst: (error: Error) => void = () => {};
    let saveSecond: () => void = () => {};
    jest
      .mocked(peopleApi.follow)
      .mockImplementationOnce(() => new Promise((_resolve, reject) => (failFirst = reject)))
      .mockImplementationOnce(
        (_tmdbId, notifyGroups = null) =>
          new Promise((resolve) => {
            saveSecond = () => {
              serverFollows(notifyGroups);
              resolve({ isFollowing: true, notifyGroups });
            };
          }),
      );
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const dialog = await renderDialog();
    const acting = await loadedSwitch(dialog, 'Акторські ролі');
    const writing = within(dialog).getByRole('switch', { name: 'Сценарії' });

    fireEvent.click(acting);
    await waitFor(() => expect(acting).not.toBeChecked());
    fireEvent.click(writing);
    await waitFor(() => expect(writing).not.toBeChecked());
    expect(peopleApi.follow).toHaveBeenCalledTimes(1);

    act(() => failFirst(new Error('offline')));

    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalledTimes(2));
    expect(peopleApi.follow).toHaveBeenNthCalledWith(1, 137427, ['directing', 'writing']);
    expect(peopleApi.follow).toHaveBeenNthCalledWith(2, 137427, ['directing']);
    expect(toast.danger).toHaveBeenCalledTimes(1);
    expect(writing).not.toBeChecked();
    expect(acting).not.toBeChecked();

    act(() => saveSecond());

    const directing = within(dialog).getByRole('switch', { name: 'Режисура' });
    await waitFor(() => expect(directing).toBeDisabled());
    expect(directing).toBeChecked();
    expect(writing).not.toBeChecked();
    expect(acting).not.toBeChecked();
  });

  it('unfollows with an undo that brings the chosen roles back', async () => {
    serverFollows(['directing']);
    const onOpenChange = jest.fn();
    const dialog = await renderDialog(onOpenChange);
    await loadedSwitch(dialog, 'Сценарії');

    fireEvent.click(within(dialog).getByRole('button', { name: uk.followPerson.unfollow }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalledWith(137427));
    expect(toast).toHaveBeenCalledWith(
      'Більше не стежите: Дені Вільнев',
      expect.objectContaining({
        actionProps: expect.objectContaining({ children: uk.followPerson.undo }),
      }),
    );

    const [, options] = jest.mocked(toast).mock.calls[0];
    act(() => options?.actionProps?.onPress?.({} as never));

    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalledWith(137427, ['directing']));
  });

  it('sends the undo only after the unfollow reached the server', async () => {
    serverFollows(['directing']);
    let finishUnfollow: (value: { isFollowing: boolean }) => void = () => {};
    jest
      .mocked(peopleApi.unfollow)
      .mockImplementation(() => new Promise((resolve) => (finishUnfollow = resolve)));
    const dialog = await renderDialog();
    await loadedSwitch(dialog, 'Сценарії');

    fireEvent.click(within(dialog).getByRole('button', { name: uk.followPerson.unfollow }));
    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalled());
    const [, options] = jest.mocked(toast).mock.calls[0];
    act(() => options?.actionProps?.onPress?.({} as never));

    expect(peopleApi.follow).not.toHaveBeenCalled();
    act(() => finishUnfollow({ isFollowing: false }));
    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalledWith(137427, ['directing']));
  });

  it('leaves out the follow date when the server sends one it cannot read', async () => {
    jest
      .mocked(peopleApi.getFollow)
      .mockResolvedValue({ tmdbId: 137427, followedAt: 'not-a-date', notifyGroups: null });
    const dialog = await renderDialog();

    await loadedSwitch(dialog, 'Сценарії');

    expect(within(dialog).queryByText(/Стежиш з/)).not.toBeInTheDocument();
  });

  it('closes on «Готово» without saving anything', async () => {
    serverFollows(null);
    const onOpenChange = jest.fn();
    const dialog = await renderDialog(onOpenChange);

    fireEvent.click(within(dialog).getByRole('button', { name: uk.followPerson.done }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(peopleApi.follow).not.toHaveBeenCalled();
  });

  it('shows the same header in the desktop modal', async () => {
    mockViewport({ isDesktop: true });
    serverFollows(null);

    const dialog = await renderDialog();

    expect(dialog).toHaveClass('modal__dialog');
    expect(await within(dialog).findByText('Стежите з 1 грудня')).toBeInTheDocument();
  });
});
