import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { peopleApi, type FollowedPerson, type PersonGroupSummary } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { FollowSettingsDialog } from './follow-settings-dialog';

jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: {
    getFollowedIds: jest.fn(),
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

function followed(notifyGroups: FollowedPerson['notifyGroups']): FollowedPerson {
  return {
    tmdbId: 137427,
    name: 'Дені Вільнев',
    slug: 'denis-villeneuve',
    profile: null,
    followedAt: new Date(new Date().getFullYear(), 11, 1, 12).toISOString(),
    notifyGroups,
    nextUpcoming: null,
    progress: { seen: 7, total: 39, inCatalog: 30 },
  };
}

function serverFollows(notifyGroups: FollowedPerson['notifyGroups']) {
  jest
    .mocked(peopleApi.listFollowed)
    .mockResolvedValue({ data: [followed(notifyGroups)], meta: { hasMore: false } } as never);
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
  const roleSwitch = within(dialog).getByRole('switch', { name });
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

    expect(await within(dialog).findByText('Стежиш з 1 грудня')).toBeInTheDocument();
    expect(within(dialog).getByText(uk.followPerson.notifyAbout)).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Режисура25 робіт · 2 скоро', 'Сценарії10 робіт · 1 скоро', 'Акторські ролі4 ролі']);
    expect(within(dialog).queryByRole('switch', { name: uk.person.groups.creator })).toBeNull();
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
    expect(within(dialog).getByRole('switch', { name: 'Сценарії' })).not.toBeChecked();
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

  it('unfollows with an undo that brings the chosen roles back', async () => {
    serverFollows(['directing']);
    const onOpenChange = jest.fn();
    const dialog = await renderDialog(onOpenChange);
    await loadedSwitch(dialog, 'Сценарії');

    fireEvent.click(within(dialog).getByRole('button', { name: uk.followPerson.unfollow }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalledWith(137427));
    expect(toast).toHaveBeenCalledWith(
      'Більше не стежиш: Дені Вільнев',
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
    expect(await within(dialog).findByText('Стежиш з 1 грудня')).toBeInTheDocument();
  });
});
