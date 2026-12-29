import type { ReactNode } from 'react';
import fc from 'fast-check';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/error';
import { AuthProvider, useAuth } from '../auth-context';
import { authApi, type MeDto } from '../auth.client';
import { tokenStorage } from '../token-storage';
import { userSnapshot } from '../user-snapshot';

jest.mock('ky', () => ({ HTTPError: class HTTPError extends Error {} }));
jest.mock('../../api/client', () => ({ setTokenGetter: jest.fn() }));
jest.mock('../auth.client', () => ({ authApi: { me: jest.fn() } }));
jest.mock('../cross-tab-sync', () => ({
  initCrossTabSync: jest.fn(),
  destroyCrossTabSync: jest.fn(),
  broadcastLogout: jest.fn(),
}));
jest.mock('../proactive-refresh', () => ({
  scheduleProactiveRefresh: jest.fn(),
  cancelProactiveRefresh: jest.fn(),
}));

const me = authApi.me as jest.Mock;

const remembered = { id: 'user-1', username: 'olena' } as MeDto;
const fresh = { id: 'user-1', username: 'olena-renamed' } as MeDto;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function Probe() {
  const { user, isLoading } = useAuth();
  return <p>{isLoading ? 'loading' : (user?.username ?? 'signed-out')}</p>;
}

function shown() {
  return screen.getByRole('paragraph').textContent;
}

function renderAuth(rememberUser: boolean, children: ReactNode = <Probe />) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider rememberUser={rememberUser}>{children}</AuthProvider>
    </QueryClientProvider>,
  );
}

describe('remembered user', () => {
  beforeEach(() => {
    localStorage.clear();
    me.mockReset();
  });

  it('shows the remembered user before the session check answers', async () => {
    tokenStorage.setTokens('access', 'refresh');
    userSnapshot.write(remembered);
    const session = deferred<MeDto>();
    me.mockReturnValue(session.promise);

    renderAuth(true);

    expect(shown()).toBe('olena');

    await act(async () => session.resolve(fresh));

    expect(shown()).toBe('olena-renamed');
    expect(userSnapshot.read()).toEqual(fresh);
  });

  it('keeps the remembered user when the network fails', async () => {
    tokenStorage.setTokens('access', 'refresh');
    userSnapshot.write(remembered);
    const session = deferred<MeDto>();
    me.mockReturnValue(session.promise);

    renderAuth(true);
    await act(async () => session.reject(new TypeError('Failed to fetch')));

    expect(shown()).toBe('olena');
    expect(userSnapshot.read()).toEqual(remembered);
  });

  it('keeps the remembered user when the token refresh fails for now', async () => {
    tokenStorage.setTokens('access', 'refresh');
    userSnapshot.write(remembered);
    const session = deferred<MeDto>();
    me.mockReturnValue(session.promise);

    renderAuth(true);
    await act(async () => session.reject(new ApiError('UNAUTHORIZED', 401, 'Unauthorized')));

    expect(shown()).toBe('olena');
    expect(userSnapshot.read()).toEqual(remembered);
  });

  it('forgets the user once the session is rejected', async () => {
    tokenStorage.setTokens('access', 'refresh');
    userSnapshot.write(remembered);
    const session = deferred<MeDto>();
    me.mockReturnValue(session.promise);

    renderAuth(true);
    await act(async () => {
      tokenStorage.clearTokens();
      session.reject(new ApiError('UNAUTHORIZED', 401, 'Unauthorized'));
    });

    expect(shown()).toBe('signed-out');
    expect(userSnapshot.read()).toBeNull();
  });

  it('ignores and clears a snapshot left without tokens', async () => {
    userSnapshot.write(remembered);

    renderAuth(true);
    await act(async () => {});

    expect(shown()).toBe('signed-out');
    expect(me).not.toHaveBeenCalled();
    expect(userSnapshot.read()).toBeNull();
  });

  it('waits for the session check when remembering is off', async () => {
    tokenStorage.setTokens('access', 'refresh');
    userSnapshot.write(remembered);
    const session = deferred<MeDto>();
    me.mockReturnValue(session.promise);

    renderAuth(false);

    expect(shown()).toBe('loading');

    await act(async () => session.resolve(fresh));

    expect(shown()).toBe('olena-renamed');
    expect(userSnapshot.read()).toEqual(remembered);
  });
});

describe('user snapshot', () => {
  beforeEach(() => localStorage.clear());

  it.each(['not json', 'null', '42', '{"username":"no-id"}'])('rejects %s', (raw) => {
    localStorage.setItem('ratingo_user', raw);

    expect(userSnapshot.read()).toBeNull();
  });

  it('keeps working when the device refuses storage', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const refuse = () => {
      throw new DOMException('quota', 'QuotaExceededError');
    };
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);

    expect(() => userSnapshot.write(remembered)).not.toThrow();
    expect(userSnapshot.read()).toBeNull();
    expect(warn).toHaveBeenCalled();

    setItem.mockRestore();
    getItem.mockRestore();
    warn.mockRestore();
  });

  it('never throws and only returns users with an id', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (raw) => {
        localStorage.setItem('ratingo_user', raw);
        const user = userSnapshot.read();
        return user === null || typeof user.id === 'string';
      }),
    );
  });
});

describe('who may moderate', () => {
  function RoleProbe() {
    const { canModerate, isAdmin } = useAuth();
    return <p>{JSON.stringify({ canModerate, isAdmin })}</p>;
  }

  beforeEach(() => {
    localStorage.clear();
    tokenStorage.setTokens('access', 'refresh');
    me.mockReset();
  });

  it.each([
    ['an admin', { role: 'admin', moderation: { role: 'admin' } }, true, true],
    ['a moderator', { role: 'user', moderation: { role: 'moderator' } }, true, false],
    ['a viewer', { role: 'user', moderation: { role: null } }, false, false],
    ['a viewer remembered before the role existed', { role: 'user' }, false, false],
  ])('%s', async (_who, user, canModerate, isAdmin) => {
    me.mockResolvedValue({ ...remembered, ...user });

    renderAuth(true, <RoleProbe />);
    await act(async () => {});

    expect(JSON.parse(shown() ?? '')).toEqual({ canModerate, isAdmin });
  });
});
