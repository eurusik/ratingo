import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { peopleApi } from '@/shared/api';
import { isAutomatedBrowser } from '@/shared/visitor';
import { creditFixture, personFixture } from './person-fixtures.testing';
import { refetchPeopleCatalog } from './person-queries';
import { STUB_RETRIES, STUB_RETRY_MS, usePersonPage } from './use-person-page';

jest.mock('@/shared/visitor', () => ({ isAutomatedBrowser: jest.fn(() => false) }));

jest.mock('@/shared/api', () => ({
  peopleApi: { getPerson: jest.fn() },
  SKIP_BROWSER_CACHE: 'skip-browser-cache',
}));

const getPerson = jest.mocked(peopleApi.getPerson);
const automatedBrowser = jest.mocked(isAutomatedBrowser);
const STUB = personFixture({ isStub: true, biography: null, groups: [], credits: [] });
const FULL = personFixture();

let client: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

async function waitOneRetry() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(STUB_RETRY_MS);
  });
}

describe('usePersonPage', () => {
  let loadedAt: number;

  beforeEach(() => {
    jest.useFakeTimers();
    getPerson.mockReset();
    automatedBrowser.mockReturnValue(false);
    loadedAt = Date.now();
    client = new QueryClient();
  });

  afterEach(() => jest.useRealTimers());

  it('serves a complete person as it came from the server, without requests', async () => {
    const { result } = renderHook(() => usePersonPage(FULL, loadedAt), { wrapper });

    await waitOneRetry();

    expect(result.current.stub).toBe('complete');
    expect(result.current.person).toBe(FULL);
    expect(getPerson).not.toHaveBeenCalled();
  });

  it('never asks again for a stub in a crawler that runs scripts', async () => {
    automatedBrowser.mockReturnValue(true);
    getPerson.mockResolvedValue(FULL);
    const { result } = renderHook(() => usePersonPage(STUB, loadedAt), { wrapper });

    for (let attempt = 0; attempt < STUB_RETRIES + 1; attempt += 1) await waitOneRetry();

    expect(getPerson).not.toHaveBeenCalled();
    expect(result.current.person).toBe(STUB);
  });

  it('asks again until the filmography arrives', async () => {
    getPerson.mockResolvedValueOnce(STUB).mockResolvedValue(FULL);
    const { result } = renderHook(() => usePersonPage(STUB, loadedAt), { wrapper });

    expect(result.current.stub).toBe('loading');
    await waitOneRetry();
    expect(result.current.stub).toBe('loading');
    await waitOneRetry();

    await waitFor(() => expect(result.current.stub).toBe('complete'));
    expect(result.current.person.groups).toEqual(FULL.groups);
  });

  it('gives up after a bounded number of tries, errors included', async () => {
    getPerson.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(STUB);
    const { result } = renderHook(() => usePersonPage(STUB, loadedAt), { wrapper });

    for (let attempt = 0; attempt < STUB_RETRIES + 2; attempt += 1) await waitOneRetry();

    expect(result.current.stub).toBe('failed');
    expect(getPerson).toHaveBeenCalledTimes(STUB_RETRIES);
  });

  it('starts a fresh bounded round when the viewer asks to try again', async () => {
    getPerson.mockResolvedValue(STUB);
    const { result } = renderHook(() => usePersonPage(STUB, loadedAt), { wrapper });
    for (let attempt = 0; attempt < STUB_RETRIES + 1; attempt += 1) await waitOneRetry();
    expect(result.current.stub).toBe('failed');

    getPerson.mockResolvedValueOnce(STUB).mockResolvedValue(FULL);
    act(() => result.current.retryStub());

    expect(result.current.stub).toBe('loading');
    await waitOneRetry();
    await waitFor(() => expect(result.current.stub).toBe('complete'));
    expect(getPerson).toHaveBeenCalledTimes(STUB_RETRIES + 2);
  });

  it('picks up a refreshed person after a title was added to Ratingo', async () => {
    const imported = creditFixture({ tmdbId: 46738, title: 'Пожежі' });
    const refreshed = personFixture({ knownFor: [imported] });
    getPerson.mockResolvedValue(refreshed);
    const { result } = renderHook(() => usePersonPage(FULL, loadedAt), { wrapper });
    await jest.advanceTimersByTimeAsync(1);

    await act(() => refetchPeopleCatalog(client));

    await waitFor(() => expect(result.current.person.knownFor).toEqual([imported]));
    expect(getPerson).toHaveBeenCalledTimes(1);
    expect(result.current.stub).toBe('complete');
  });

  it('serves a newly rendered person over one cached from an earlier render', () => {
    const earlier = personFixture({ knownFor: [] });
    renderHook(() => usePersonPage(earlier, loadedAt - 1000), { wrapper }).unmount();

    const { result } = renderHook(() => usePersonPage(FULL, loadedAt), { wrapper });

    expect(result.current.person).toBe(FULL);
    expect(getPerson).not.toHaveBeenCalled();
  });

  it('asks the API past the browser cache', async () => {
    getPerson.mockResolvedValue(FULL);
    renderHook(() => usePersonPage(FULL, loadedAt), { wrapper });

    await act(() => refetchPeopleCatalog(client));

    expect(getPerson).toHaveBeenCalledWith(FULL.tmdbId, { cache: 'skip-browser-cache' });
  });
});
