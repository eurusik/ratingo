import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mediaImportApi } from '@/shared/api';
import { useWarmImportReview } from './review-queries';

jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

jest.mock('@/shared/api', () => ({
  mediaImportApi: { getReview: jest.fn() },
}));

function wrapperFor(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('useWarmImportReview', () => {
  afterEach(() => jest.clearAllMocks());

  it('loads the review ahead of the import screen for someone who imported', async () => {
    jest
      .mocked(mediaImportApi.getReview)
      .mockResolvedValue({ missingTitles: [], showsWithoutProgress: [] });
    const client = new QueryClient();

    renderHook(() => useWarmImportReview(true), { wrapper: wrapperFor(client) });

    await waitFor(() => expect(mediaImportApi.getReview).toHaveBeenCalledTimes(1));
  });

  it('asks nothing for someone who never imported', () => {
    const client = new QueryClient();

    renderHook(() => useWarmImportReview(false), { wrapper: wrapperFor(client) });

    expect(mediaImportApi.getReview).not.toHaveBeenCalled();
  });
});
