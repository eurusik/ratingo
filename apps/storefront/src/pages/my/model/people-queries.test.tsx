import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FOLLOWED_PEOPLE_KEY, FOLLOWED_UPCOMING_KEY, useCanReadPeople } from '@/entities/person';
import { peopleApi } from '@/shared/api';
import { useFollowedPeople, useFollowedUpcoming } from './people-queries';

jest.mock('@/entities/person', () => ({
  ...jest.requireActual<object>('@/entities/person'),
  useCanReadPeople: jest.fn(),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual<object>('@/shared/api'),
  peopleApi: { listFollowed: jest.fn(), getUpcoming: jest.fn() },
}));

function wrapperWith(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function clientWithAnotherViewersPeople() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(FOLLOWED_PEOPLE_KEY, [{ tmdbId: 1, name: 'Чужа людина' }]);
  queryClient.setQueryData(FOLLOWED_UPCOMING_KEY, [{ tmdbId: 2, title: 'Чужий тайтл' }]);
  return queryClient;
}

beforeEach(() => jest.clearAllMocks());

describe('people queries', () => {
  it('shows nothing from a cache that belongs to another viewer', () => {
    jest.mocked(useCanReadPeople).mockReturnValue(false);
    const wrapper = wrapperWith(clientWithAnotherViewersPeople());

    const people = renderHook(() => useFollowedPeople(), { wrapper });
    const upcoming = renderHook(() => useFollowedUpcoming(), { wrapper });

    expect(people.result.current).toBeNull();
    expect(upcoming.result.current).toBeNull();
    expect(peopleApi.listFollowed).not.toHaveBeenCalled();
    expect(peopleApi.getUpcoming).not.toHaveBeenCalled();
  });

  it('loads every page of the followed people once the cache is the viewer’s own', async () => {
    jest.mocked(useCanReadPeople).mockReturnValue(true);
    jest
      .mocked(peopleApi.listFollowed)
      .mockResolvedValue({ data: [], meta: { hasMore: false } } as never);
    const wrapper = wrapperWith(new QueryClient());

    const { result } = renderHook(() => useFollowedPeople(), { wrapper });

    await waitFor(() => expect(result.current?.data).toEqual([]));
    expect(peopleApi.listFollowed).toHaveBeenCalledWith({ limit: 100, offset: 0 });
  });
});
