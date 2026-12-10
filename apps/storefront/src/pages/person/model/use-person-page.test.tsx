import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { peopleApi } from '@/shared/api';
import { personFixture } from './person-fixtures.testing';
import { STUB_RETRIES, STUB_RETRY_MS, usePersonPage } from './use-person-page';

jest.mock('@/shared/api', () => ({ peopleApi: { getPerson: jest.fn() } }));

const getPerson = jest.mocked(peopleApi.getPerson);
const STUB = personFixture({ isStub: true, biography: null, groups: [], credits: [] });
const FULL = personFixture();

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

async function waitOneRetry() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(STUB_RETRY_MS);
  });
}

describe('usePersonPage', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    getPerson.mockReset();
  });

  afterEach(() => jest.useRealTimers());

  it('serves a complete person as it came from the server, without requests', async () => {
    const { result } = renderHook(() => usePersonPage(FULL, Date.now()), { wrapper });

    await waitOneRetry();

    expect(result.current.stub).toBe('complete');
    expect(result.current.person).toBe(FULL);
    expect(getPerson).not.toHaveBeenCalled();
  });

  it('asks again until the filmography arrives', async () => {
    getPerson.mockResolvedValueOnce(STUB).mockResolvedValue(FULL);
    const { result } = renderHook(() => usePersonPage(STUB, Date.now()), { wrapper });

    expect(result.current.stub).toBe('loading');
    await waitOneRetry();
    expect(result.current.stub).toBe('loading');
    await waitOneRetry();

    await waitFor(() => expect(result.current.stub).toBe('complete'));
    expect(result.current.person.groups).toEqual(FULL.groups);
  });

  it('gives up after a bounded number of tries, errors included', async () => {
    getPerson.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(STUB);
    const { result } = renderHook(() => usePersonPage(STUB, Date.now()), { wrapper });

    for (let attempt = 0; attempt < STUB_RETRIES + 2; attempt += 1) await waitOneRetry();

    expect(result.current.stub).toBe('failed');
    expect(getPerson).toHaveBeenCalledTimes(STUB_RETRIES);
  });

  it('starts a fresh bounded round when the viewer asks to try again', async () => {
    getPerson.mockResolvedValue(STUB);
    const { result } = renderHook(() => usePersonPage(STUB, Date.now()), { wrapper });
    for (let attempt = 0; attempt < STUB_RETRIES + 1; attempt += 1) await waitOneRetry();
    expect(result.current.stub).toBe('failed');

    getPerson.mockResolvedValueOnce(STUB).mockResolvedValue(FULL);
    act(() => result.current.retryStub());

    expect(result.current.stub).toBe('loading');
    await waitOneRetry();
    await waitFor(() => expect(result.current.stub).toBe('complete'));
    expect(getPerson).toHaveBeenCalledTimes(STUB_RETRIES + 2);
  });
});
