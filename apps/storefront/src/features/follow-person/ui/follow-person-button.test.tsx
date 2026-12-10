import { useEffect, type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { useForgetPeopleOnUserChange } from '@/entities/person';
import { peopleApi, type PersonGroupSummary } from '@/shared/api';
import { closeAuth, useAuthRequest, type AuthRequest } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { showUndoToast, track } from '@/shared/lib';
import { usePersonFollows } from '../model/person-follows';
import { FollowPersonButton } from './follow-person-button';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: {
    getFollowedIds: jest.fn(),
    getFollow: jest.fn(),
    follow: jest.fn(),
    unfollow: jest.fn(),
  },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  track: jest.fn(),
  showUndoToast: jest.fn(),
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
  { group: 'directing', total: 25, movies: 20, shows: 5, upcoming: 2 },
];

function signInAs(userId: string | null) {
  jest.mocked(useAuth).mockReturnValue({
    isAuthenticated: userId !== null,
    isLoading: false,
    user: userId ? { id: userId } : null,
  } as ReturnType<typeof useAuth>);
}

function signIn(isAuthenticated: boolean) {
  signInAs(isAuthenticated ? 'user-1' : null);
}

function PeopleOwner() {
  useForgetPeopleOnUserChange();
  return null;
}

const seeAuthRequest = jest.fn<void, [AuthRequest | null]>();

function lastAuthRequest(): AuthRequest | null {
  return seeAuthRequest.mock.lastCall?.[0] ?? null;
}

function AuthRequestProbe() {
  const request = useAuthRequest();
  useEffect(() => seeAuthRequest(request), [request]);
  return null;
}

const seeFollows = jest.fn<void, [ReturnType<typeof usePersonFollows>]>();

function RoleChanger() {
  const follows = usePersonFollows();
  useEffect(() => seeFollows(follows), [follows]);
  return null;
}

function renderButtons(count: number) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        <PeopleOwner />
        {children}
        <AuthRequestProbe />
      </I18nProvider>
    </QueryClientProvider>
  );
  const view = render(buttons(count), { wrapper });
  return { ...view, queryClient };
}

function buttons(count: number) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <FollowPersonButton
          key={index}
          person={VILLENEUVE}
          groups={GROUPS}
          defaultGroup="directing"
        />
      ))}
    </>
  );
}

function renderButton() {
  return renderButtons(1);
}

beforeEach(() => {
  jest.clearAllMocks();
  act(() => closeAuth());
  jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
  jest.mocked(peopleApi.getFollow).mockResolvedValue({
    tmdbId: 137427,
    followedAt: '2026-12-01T10:00:00.000Z',
    notifyGroups: null,
  });
  jest.mocked(peopleApi.follow).mockImplementation(async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    return { isFollowing: true, notifyGroups: null };
  });
});

describe('FollowPersonButton for a guest', () => {
  it('asks to sign in with the follow intent and follows once signed in', async () => {
    signIn(false);
    renderButton();

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    expect(peopleApi.follow).not.toHaveBeenCalled();
    expect(lastAuthRequest()?.intent).toEqual({
      kind: 'follow',
      title: 'Дені Вільнев',
      personTmdbId: 137427,
    });

    signIn(true);
    act(() => lastAuthRequest()?.onSignedIn?.());

    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalledWith(137427));
  });

  it('shows «Стежиш» right after sign-in, before the followed ids arrive', async () => {
    signIn(false);
    jest.mocked(peopleApi.getFollowedIds).mockReturnValue(new Promise(() => {}));
    jest.mocked(peopleApi.follow).mockReturnValue(new Promise(() => {}));
    renderButton();
    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    signIn(true);
    act(() => lastAuthRequest()?.onSignedIn?.());

    expect(
      await screen.findByRole('button', { name: uk.followPerson.following }),
    ).toBeInTheDocument();
  });
});

describe('FollowPersonButton for a signed-in viewer', () => {
  beforeEach(() => signIn(true));

  it('follows with every role at once and offers the settings', async () => {
    renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    expect(await screen.findByRole('button', { name: uk.followPerson.following })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
    expect(peopleApi.follow).toHaveBeenCalledWith(137427);
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        uk.followPerson.followed,
        expect.objectContaining({
          actionProps: expect.objectContaining({ children: uk.followPerson.configure }),
        }),
      ),
    );
    expect(track).toHaveBeenCalledWith('follow_person', { action: 'follow' });
  });

  it('opens the settings from the toast', async () => {
    renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    await waitFor(() => expect(toast).toHaveBeenCalled());

    const [, options] = jest.mocked(toast).mock.calls[0];
    act(() => options?.actionProps?.onPress?.({} as never));

    expect(await screen.findByRole('dialog', { name: 'Дені Вільнев' })).toBeInTheDocument();
  });

  it('ignores «Налаштувати» once the person is no longer on screen', async () => {
    const { unmount } = renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    unmount();

    const [, options] = jest.mocked(toast).mock.calls[0];
    act(() => options?.actionProps?.onPress?.({} as never));
    renderButton();

    expect(
      await screen.findByRole('button', { name: uk.followPerson.following }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('puts focus back on the button after settings opened from the toast', async () => {
    renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    await waitFor(() => expect(toast).toHaveBeenCalled());

    const [, options] = jest.mocked(toast).mock.calls[0];
    act(() => options?.actionProps?.onPress?.({} as never));

    const dialog = await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    fireEvent.click(within(dialog).getByRole('button', { name: uk.followPerson.done }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: uk.followPerson.following })).toHaveFocus(),
    );
  });

  it('keeps the settings closed when an old toast is pressed after unfollowing', async () => {
    jest.mocked(peopleApi.unfollow).mockImplementation(async () => {
      jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
      return { isFollowing: false };
    });
    renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    const [, followedToast] = jest.mocked(toast).mock.calls[0];

    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));
    const dialog = await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    const unfollow = within(dialog).getByRole('button', { name: uk.followPerson.unfollow });
    await waitFor(() => expect(unfollow).toBeEnabled());
    fireEvent.click(unfollow);
    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalled());
    expect(toast.close).toHaveBeenCalledWith('toast-id');

    act(() => followedToast?.actionProps?.onPress?.({} as never));
    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.follow }));

    await screen.findByRole('button', { name: uk.followPerson.following });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the settings loading, not failing, when following again after an unfollow', async () => {
    jest.mocked(peopleApi.unfollow).mockImplementation(async () => {
      jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
      return { isFollowing: false };
    });
    renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));
    const dialog = await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    const unfollow = within(dialog).getByRole('button', { name: uk.followPerson.unfollow });
    await waitFor(() => expect(unfollow).toBeEnabled());
    fireEvent.click(unfollow);
    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    jest.mocked(peopleApi.getFollow).mockReturnValue(new Promise(() => {}));
    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.follow }));
    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));

    const reopened = await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    expect(within(reopened).queryByText(uk.followPerson.loadFailed)).toBeNull();
    expect(within(reopened).getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it('forgets an open settings request once the person is no longer followed', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    const { queryClient } = renderButton();
    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));
    await screen.findByRole('dialog', { name: 'Дені Вільнев' });

    act(() => {
      queryClient.setQueryData(['my-people', 'ids'], []);
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    act(() => {
      queryClient.setQueryData(['my-people', 'ids'], [137427]);
    });

    await screen.findByRole('button', { name: uk.followPerson.following });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the settings when already following', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    renderButton();

    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));

    expect(await screen.findByRole('dialog', { name: 'Дені Вільнев' })).toBeInTheDocument();
    expect(peopleApi.follow).not.toHaveBeenCalled();
  });

  it('opens only the settings of the button that was pressed and returns focus to it', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    renderButtons(2);
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: uk.followPerson.following })).toHaveLength(2),
    );
    const [, second] = screen.getAllByRole('button', { name: uk.followPerson.following });

    fireEvent.click(second);

    const dialog = await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: uk.followPerson.done }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(second).toHaveFocus());
  });

  it('opens the settings of the button that followed from its toast', async () => {
    renderButtons(2);
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    const [, second] = screen.getAllByRole('button', { name: uk.followPerson.follow });
    fireEvent.click(second);
    await waitFor(() => expect(toast).toHaveBeenCalled());

    const [, options] = jest.mocked(toast).mock.calls[0];
    act(() => options?.actionProps?.onPress?.({} as never));

    const dialog = await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(within(dialog).getByRole('button', { name: uk.followPerson.done }));
    await waitFor(() => expect(second).toHaveFocus());
  });

  it('flips to «Стежиш» at once even before the followed ids load', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockReturnValue(new Promise(() => {}));
    jest.mocked(peopleApi.follow).mockReturnValue(new Promise(() => {}));
    const { queryClient } = renderButton();

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    expect(
      await screen.findByRole('button', { name: uk.followPerson.following }),
    ).toBeInTheDocument();
    expect(queryClient.getQueryData(['my-people', 'ids'])).toBeUndefined();
    expect(peopleApi.getFollowedIds).toHaveBeenCalledTimes(2);
  });

  it('adds the person to followed ids that are already loaded', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([287]);
    jest.mocked(peopleApi.follow).mockReturnValue(new Promise(() => {}));
    const { queryClient } = renderButton();
    await waitFor(() => expect(queryClient.getQueryData(['my-people', 'ids'])).toEqual([287]));

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    await waitFor(() =>
      expect(queryClient.getQueryData(['my-people', 'ids'])).toEqual([287, 137427]),
    );
  });

  it('forgets the guessed ids when following fails before they loaded', async () => {
    jest
      .mocked(peopleApi.getFollowedIds)
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValue([]);
    jest.mocked(peopleApi.follow).mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    renderButton();

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    await waitFor(() => expect(toast.danger).toHaveBeenCalledWith(uk.followPerson.failed));
    expect(await screen.findByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();
  });

  it('never shows the previous user’s follows to the next one', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    let failUnfollow: (error: Error) => void = () => {};
    jest
      .mocked(peopleApi.unfollow)
      .mockReturnValue(new Promise((_resolve, reject) => (failUnfollow = reject)));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender, queryClient } = renderButton();
    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));
    const dialog = await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    const unfollow = within(dialog).getByRole('button', { name: uk.followPerson.unfollow });
    await waitFor(() => expect(unfollow).toBeEnabled());
    fireEvent.click(unfollow);
    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalled());

    let resolveSecondUser: (ids: number[]) => void = () => {};
    jest
      .mocked(peopleApi.getFollowedIds)
      .mockReturnValue(new Promise((resolve) => (resolveSecondUser = resolve)));
    signInAs('user-2');
    rerender(<FollowPersonButton person={VILLENEUVE} groups={GROUPS} defaultGroup="directing" />);
    expect(screen.getByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();

    await act(async () => failUnfollow(new Error('offline')));
    expect(screen.getByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();
    expect(queryClient.getQueryData(['my-people', 'ids'])).toBeUndefined();

    await act(async () => resolveSecondUser([]));
    expect(screen.getByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: uk.followPerson.following })).toBeNull();
  });

  it('opens another button for the person when the one that followed is gone', async () => {
    const { rerender } = renderButtons(2);
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    const [first, second] = screen.getAllByRole('button', { name: uk.followPerson.follow });
    fireEvent.click(second);
    await waitFor(() => expect(toast).toHaveBeenCalled());
    rerender(buttons(1));

    const [, options] = jest.mocked(toast).mock.calls[0];
    act(() => options?.actionProps?.onPress?.({} as never));

    await screen.findByRole('dialog', { name: 'Дені Вільнев' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(first).toHaveAttribute('aria-expanded', 'true');
  });

  it('does not greet the next user with the previous user’s follow', async () => {
    let finishFollow: () => void = () => {};
    jest.mocked(peopleApi.follow).mockReturnValue(
      new Promise((resolve) => {
        finishFollow = () => resolve({ isFollowing: true, notifyGroups: null });
      }),
    );
    const { rerender, queryClient } = renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalled());

    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    signInAs('user-2');
    rerender(buttons(1));
    await act(async () => finishFollow());

    expect(toast).not.toHaveBeenCalled();
    await waitFor(() => expect(queryClient.getQueryData(['my-people', 'ids'])).toEqual([]));
    expect(screen.getByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();
  });

  it('goes back to «Стежити» when following fails', async () => {
    jest.mocked(peopleApi.follow).mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    renderButton();
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    await waitFor(() => expect(toast.danger).toHaveBeenCalledWith(uk.followPerson.failed));
    expect(screen.getByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('FollowPersonButton after a failed change with others in flight', () => {
  beforeEach(() => signIn(true));

  it('reloads the follow state once an earlier change fails', async () => {
    let failFollow: (error: Error) => void = () => {};
    jest
      .mocked(peopleApi.follow)
      .mockReturnValueOnce(new Promise((_resolve, reject) => (failFollow = reject)))
      .mockResolvedValueOnce({ isFollowing: true, notifyGroups: ['directing'] });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = renderButtons(1);
    rerender(
      <>
        {buttons(1)}
        <RoleChanger />
      </>,
    );
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    await screen.findByRole('button', { name: uk.followPerson.following });
    act(() => seeFollows.mock.lastCall?.[0].setNotifyGroups(VILLENEUVE, ['directing']));
    await act(async () => failFollow(new Error('offline')));

    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();
  });
});

describe('FollowPersonButton before the roles are known', () => {
  beforeEach(() => signIn(true));

  it('follows a person without roles yet and offers no settings until the roles arrive', async () => {
    const { rerender } = renderButtons(0);
    rerender(<FollowPersonButton person={VILLENEUVE} groups={[]} defaultGroup={null} />);
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));

    const following = await screen.findByRole('button', { name: uk.followPerson.following });
    expect(following).not.toHaveAttribute('aria-haspopup');
    expect(following).toHaveAttribute('aria-pressed', 'true');
    expect(peopleApi.follow).toHaveBeenCalledWith(137427);
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(jest.mocked(toast).mock.calls[0][1]?.actionProps).toBeUndefined();

    rerender(<FollowPersonButton person={VILLENEUVE} groups={GROUPS} defaultGroup="directing" />);

    expect(screen.getByRole('button', { name: uk.followPerson.following })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
  });
});

describe('FollowPersonButton for a person without roles', () => {
  beforeEach(() => signIn(true));

  it('unfollows on a tap with an undo that follows again', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    jest.mocked(peopleApi.unfollow).mockImplementation(async () => {
      jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
      return { isFollowing: false };
    });
    const { rerender } = renderButtons(0);
    rerender(<FollowPersonButton person={VILLENEUVE} groups={[]} defaultGroup={null} />);

    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));

    expect(await screen.findByRole('button', { name: uk.followPerson.follow })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalledWith(137427));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(showUndoToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Більше не стежиш: Дені Вільнев' }),
    );

    act(() => jest.mocked(showUndoToast).mock.lastCall?.[0].onUndo());

    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalledWith(137427, null));
  });

  it('does not say «Стежиш» once the follow was taken back before it was saved', async () => {
    let finishFollow: () => void = () => {};
    jest.mocked(peopleApi.follow).mockReturnValue(
      new Promise((resolve) => {
        finishFollow = () => resolve({ isFollowing: true, notifyGroups: null });
      }),
    );
    const { rerender } = renderButtons(0);
    rerender(<FollowPersonButton person={VILLENEUVE} groups={[]} defaultGroup={null} />);
    await waitFor(() => expect(peopleApi.getFollowedIds).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: uk.followPerson.follow }));
    fireEvent.click(await screen.findByRole('button', { name: uk.followPerson.following }));
    await act(async () => finishFollow());

    await waitFor(() => expect(peopleApi.unfollow).toHaveBeenCalledWith(137427));
    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: uk.followPerson.follow })).toBeInTheDocument();
  });
});
