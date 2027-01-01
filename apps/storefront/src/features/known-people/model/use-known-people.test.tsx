import { Activity, type ReactNode } from 'react';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { knownPeopleKey } from '@/entities/library';
import { peopleApi, type KnownPeople } from '@/shared/api';
import { ENTRANCE_WINDOW_MS, useKnownPeople } from './use-known-people';

const auth = {
  user: null as { id: string } | null,
  isAuthenticated: false,
};

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => auth }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: { getKnownPeople: jest.fn() },
}));

const KNOWN: KnownPeople = {
  people: [
    {
      tmdbId: 7,
      inCast: true,
      inCrew: false,
      titles: [{ type: 'show', slug: 'vedmid', title: 'Ведмідь', posterPath: '/bear.jpg' }],
    },
  ],
};

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

beforeEach(() => {
  auth.user = null;
  auth.isAuthenticated = false;
  jest.mocked(peopleApi.getKnownPeople).mockReset().mockResolvedValue(KNOWN);
});

describe('useKnownPeople', () => {
  it('asks nothing for a guest', () => {
    const { result } = renderHook(() => useKnownPeople('title-1'), {
      wrapper: wrapperFor(newClient()),
    });

    expect(result.current.people.size).toBe(0);
    expect(peopleApi.getKnownPeople).not.toHaveBeenCalled();
  });

  it('keys the answer by the viewer and slides it in when it arrives after mount', async () => {
    auth.user = { id: 'user-1' };
    auth.isAuthenticated = true;
    const queryClient = newClient();

    const { result } = renderHook(() => useKnownPeople('title-1'), {
      wrapper: wrapperFor(queryClient),
    });

    await waitFor(() => expect(result.current.people.get(7)?.titles).toHaveLength(1));
    expect(result.current.isEntering).toBe(true);
    expect(queryClient.getQueryData(knownPeopleKey('user-1', 'title-1'))).toEqual(KNOWN);
  });

  it('ends the slide window soon after the answer arrives, so rows shown later do not slide', async () => {
    auth.user = { id: 'user-1' };
    auth.isAuthenticated = true;
    const { result } = renderHook(() => useKnownPeople('title-1'), {
      wrapper: wrapperFor(newClient()),
    });
    await waitFor(() => expect(result.current.isEntering).toBe(true));

    await waitFor(() => expect(result.current.isEntering).toBe(false), {
      timeout: ENTRANCE_WINDOW_MS * 2,
    });
    expect(result.current.people.has(7)).toBe(true);
  });

  it('does not slide posters in again after leaving in the middle of the slide and coming back', async () => {
    auth.user = { id: 'user-1' };
    auth.isAuthenticated = true;
    const seen: boolean[] = [];
    function Probe() {
      seen.push(useKnownPeople('title-1').isEntering);
      return null;
    }
    const Wrapper = wrapperFor(newClient());
    const page = (mode: 'visible' | 'hidden') => (
      <Wrapper>
        <Activity mode={mode}>
          <Probe />
        </Activity>
      </Wrapper>
    );
    const { rerender } = render(page('visible'));
    await waitFor(() => expect(seen.at(-1)).toBe(true));

    rerender(page('hidden'));
    rerender(page('visible'));

    expect(seen.at(-1)).toBe(false);
  });

  it('does not slide posters in when they arrived while the page was hidden', async () => {
    auth.user = { id: 'user-1' };
    auth.isAuthenticated = true;
    let answer: (value: KnownPeople) => void = () => {};
    jest.mocked(peopleApi.getKnownPeople).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const seen: { count: number; isEntering: boolean }[] = [];
    function Probe() {
      const { people, isEntering } = useKnownPeople('title-1');
      seen.push({ count: people.size, isEntering });
      return null;
    }
    const Wrapper = wrapperFor(newClient());
    const page = (mode: 'visible' | 'hidden') => (
      <Wrapper>
        <Activity mode={mode}>
          <Probe />
        </Activity>
      </Wrapper>
    );
    const { rerender } = render(page('visible'));
    rerender(page('hidden'));
    await act(async () => {
      answer(KNOWN);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    rerender(page('visible'));

    await waitFor(() => expect(seen.at(-1)?.count).toBe(1));
    expect(seen.some(({ isEntering }) => isEntering)).toBe(false);
  });

  it('shows an answer already in the cache without the slide', () => {
    auth.user = { id: 'user-1' };
    auth.isAuthenticated = true;
    const queryClient = newClient();
    queryClient.setQueryData(knownPeopleKey('user-1', 'title-1'), KNOWN);

    const { result } = renderHook(() => useKnownPeople('title-1'), {
      wrapper: wrapperFor(queryClient),
    });

    expect(result.current.people.has(7)).toBe(true);
    expect(result.current.isEntering).toBe(false);
    expect(peopleApi.getKnownPeople).not.toHaveBeenCalled();
  });

  it('never reads the answer of another viewer', () => {
    auth.user = { id: 'user-2' };
    auth.isAuthenticated = true;
    const queryClient = newClient();
    queryClient.setQueryData(knownPeopleKey('user-1', 'title-1'), KNOWN);
    jest.mocked(peopleApi.getKnownPeople).mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useKnownPeople('title-1'), {
      wrapper: wrapperFor(queryClient),
    });

    expect(result.current.people.size).toBe(0);
  });
});
