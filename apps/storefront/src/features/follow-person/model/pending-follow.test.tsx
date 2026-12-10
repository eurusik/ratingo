import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi } from '@/shared/api';
import { hasPendingIntent, rememberPendingIntent } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { registerSettingsOpener } from './follow-settings-request';
import { useReplayFollowAfterSignIn } from './pending-follow';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: { follow: jest.fn(), getFollowedIds: jest.fn() },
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

function signIn(isAuthenticated: boolean) {
  jest.mocked(useAuth).mockReturnValue({
    isAuthenticated,
    isLoading: false,
    user: isAuthenticated ? { id: 'user-1' } : null,
  } as ReturnType<typeof useAuth>);
}

function renderReplay() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useReplayFollowAfterSignIn(), { wrapper });
}

beforeEach(() => {
  jest.clearAllMocks();
  window.sessionStorage.clear();
  jest.mocked(peopleApi.follow).mockResolvedValue({ isFollowing: true, notifyGroups: null });
});

describe('useReplayFollowAfterSignIn', () => {
  it('follows the person a guest picked before the sign-in redirect', async () => {
    rememberPendingIntent({ kind: 'follow', title: 'Дені Вільнев', personTmdbId: 137427 });
    signIn(true);

    renderReplay();

    await waitFor(() => expect(peopleApi.follow).toHaveBeenCalledWith(137427));
    expect(hasPendingIntent()).toBe(false);
  });

  it('offers no settings in the toast when nothing on screen can open them', async () => {
    rememberPendingIntent({ kind: 'follow', title: 'Дені Вільнев', personTmdbId: 137427 });
    signIn(true);

    renderReplay();

    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(jest.mocked(toast).mock.lastCall?.[1]?.actionProps).toBeUndefined();
  });

  it('offers the settings in the toast when the person’s button is on screen', async () => {
    const openSettings = jest.fn();
    const unregister = registerSettingsOpener(137427, openSettings);
    rememberPendingIntent({ kind: 'follow', title: 'Дені Вільнев', personTmdbId: 137427 });
    signIn(true);

    renderReplay();

    await waitFor(() => expect(toast).toHaveBeenCalled());
    act(() => jest.mocked(toast).mock.lastCall?.[1]?.actionProps?.onPress?.({} as never));
    expect(openSettings).toHaveBeenCalled();
    unregister();
  });

  it('leaves a save intent to the library', () => {
    rememberPendingIntent({ kind: 'save', title: 'Андор', mediaItemId: 'andor-id' });
    signIn(true);

    renderReplay();

    expect(peopleApi.follow).not.toHaveBeenCalled();
    expect(hasPendingIntent()).toBe(true);
  });

  it('waits until the viewer is signed in', () => {
    rememberPendingIntent({ kind: 'follow', title: 'Дені Вільнев', personTmdbId: 137427 });
    signIn(false);

    renderReplay();

    expect(peopleApi.follow).not.toHaveBeenCalled();
    expect(hasPendingIntent()).toBe(true);
  });
});
