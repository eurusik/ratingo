import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { UserMediaState } from '@/shared/api';
import { mediaStateKey, viewerMarkKey } from './library-keys';
import { useMediaStateStore } from './media-state';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({ libraryApi: {} }));

const REWATCH = { state: 'watching', rewatch: { viewingId: 'second', number: 2 } } as const;
const WATCHED = { state: 'caught_up', rating: 80, rewatch: null } as const;

function renderStore() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, store: renderHook(() => useMediaStateStore(), { wrapper }).result.current };
}

describe('changing what is known about a title', () => {
  it('changes the state and the mark together and puts both back', () => {
    const { queryClient, store } = renderStore();
    queryClient.setQueryData(mediaStateKey('andor'), WATCHED as Partial<UserMediaState>);
    queryClient.setQueryData(viewerMarkKey('andor'), WATCHED);

    const revert = store.patch('andor', REWATCH);

    expect(store.read('andor')).toEqual({ ...REWATCH, rating: 80 });
    expect(queryClient.getQueryData(viewerMarkKey('andor'))).toEqual({ ...REWATCH, rating: 80 });

    revert();

    expect(store.read('andor')).toEqual(WATCHED);
    expect(queryClient.getQueryData(viewerMarkKey('andor'))).toEqual(WATCHED);
  });

  it('keeps a rating given in the meantime when the change is taken back', () => {
    const { queryClient, store } = renderStore();
    queryClient.setQueryData(mediaStateKey('andor'), WATCHED as Partial<UserMediaState>);
    const revert = store.patch('andor', REWATCH);
    queryClient.setQueryData(mediaStateKey('andor'), { ...REWATCH, rating: 95 });

    revert();

    expect(store.read('andor')).toEqual({ ...WATCHED, rating: 95 });
  });

  it('invents nothing for a title it has not loaded', () => {
    const { queryClient, store } = renderStore();

    store.patch('andor', REWATCH)();

    expect(store.read('andor')).toBeNull();
    expect(queryClient.getQueryData(viewerMarkKey('andor'))).toBeUndefined();
  });
});
