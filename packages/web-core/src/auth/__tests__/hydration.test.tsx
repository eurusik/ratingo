import { Suspense, use, type ReactNode } from 'react';
import { act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server.node';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

const remembered = { id: 'user-1', username: 'olena' } as MeDto;

let lateBoundary: Promise<void> | null = null;

function LateBoundary() {
  if (lateBoundary) use(lateBoundary);
  return null;
}

function Probe() {
  const { user, isLoading } = useAuth();
  return <p>{isLoading ? 'loading' : (user?.username ?? 'signed-out')}</p>;
}

function App(): ReactNode {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider rememberUser>
        <Suspense fallback={null}>
          <LateBoundary />
          <Probe />
        </Suspense>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('useAuth during hydration', () => {
  beforeEach(() => {
    localStorage.clear();
    (authApi.me as jest.Mock).mockReturnValue(new Promise(() => {}));
  });

  it('matches the server until a late boundary hydrates, even if the user is restored first', async () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<App />);
    document.body.appendChild(container);
    tokenStorage.setTokens('access', 'refresh');
    userSnapshot.write(remembered);
    let openBoundary!: () => void;
    lateBoundary = new Promise((resolve) => {
      openBoundary = resolve;
    });
    const recoverableErrors: unknown[] = [];

    await act(async () => {
      hydrateRoot(container, <App />, {
        onRecoverableError: (error) => recoverableErrors.push(error),
      });
    });
    await act(async () => {
      lateBoundary = null;
      openBoundary();
    });

    expect(recoverableErrors).toEqual([]);
    expect(container.querySelector('p')?.textContent).toBe('olena');
  });
});
