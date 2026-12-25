import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { catalogApi, libraryApi, type ShowDetails, type UserMediaState } from '@/shared/api';
import type { Community } from './community';
import { refreshCommunity, useCommunity } from './use-community';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  catalogApi: { getShowBySlug: jest.fn(), getMovieBySlug: jest.fn() },
  libraryApi: { getMediaState: jest.fn() },
}));

const HARRY = { mediaItemId: 'harry-id', type: 'show' as const, slug: 'harri-potter' };
const FROM_PAGE: Community = { raters: [], ratingCount: 1 };
const DAY_MS = 24 * 60 * 60 * 1000;

function signIn(isAuthenticated: boolean) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ isAuthenticated, isLoading: false } as ReturnType<typeof useAuth>);
}

function ownStateChanged(msAgo: number) {
  const updatedAt = new Date(Date.now() - msAgo).toISOString();
  jest.mocked(libraryApi.getMediaState).mockResolvedValue({ updatedAt } as UserMediaState);
}

function renderCommunity() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useCommunity(HARRY, FROM_PAGE), { wrapper }) };
}

describe('useCommunity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(catalogApi.getShowBySlug).mockResolvedValue({
      stats: { communityAverageRating: 80, communityRatingCount: 2 },
    } as ShowDetails);
  });

  it('gives guests the numbers from the page without a request', async () => {
    signIn(false);
    const { result } = renderCommunity();
    await act(async () => {});

    expect(result.current).toEqual(FROM_PAGE);
    expect(catalogApi.getShowBySlug).not.toHaveBeenCalled();
  });

  it('replaces a cached page for someone who changed the title recently', async () => {
    signIn(true);
    ownStateChanged(60_000);
    const { result } = renderCommunity();

    await waitFor(() => expect(result.current).toMatchObject({ averageScore: 8, ratingCount: 2 }));
  });

  it('trusts the page when the last change is old, until a new rating', async () => {
    signIn(true);
    ownStateChanged(2 * DAY_MS);
    const { result, queryClient } = renderCommunity();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(catalogApi.getShowBySlug).not.toHaveBeenCalled();

    act(() => refreshCommunity(queryClient, HARRY.mediaItemId));
    await waitFor(() => expect(result.current.averageScore).toBe(8));
  });

  it('keeps the page numbers when the refresh fails', async () => {
    signIn(true);
    ownStateChanged(60_000);
    jest.mocked(catalogApi.getShowBySlug).mockRejectedValue(new Error('offline'));
    const { result } = renderCommunity();
    await waitFor(() => expect(catalogApi.getShowBySlug).toHaveBeenCalled());

    expect(result.current).toEqual(FROM_PAGE);
  });
});
