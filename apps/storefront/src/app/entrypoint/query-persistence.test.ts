import { QueryClient, type QueryKey } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { del, get, set } from 'idb-keyval';
import { tokenStorage } from '@ratingo/web-core/auth';
import {
  deviceQueryPersister,
  isPersistedQuery,
  keepPersistedQueriesInMemory,
} from './query-persistence';

jest.mock('idb-keyval', () => ({ get: jest.fn(), set: jest.fn(), del: jest.fn() }));
jest.mock('@ratingo/web-core/auth', () => ({ tokenStorage: { hasTokens: jest.fn() } }));

const hasTokens = tokenStorage.hasTokens as jest.Mock;

const KEPT_FOR_MS = 7 * 24 * 60 * 60 * 1000;

const persistedClient = {
  timestamp: 1,
  buster: 'build',
  clientState: { queries: [], mutations: [] },
} as PersistedClient;

function cachedQuery(queryKey: QueryKey) {
  const client = new QueryClient();
  client.setQueryData(queryKey, { data: [] });
  const query = client.getQueryCache().find({ queryKey, exact: true });
  if (!query) throw new Error('query was not cached');
  return query;
}

describe('isPersistedQuery', () => {
  it.each([
    [['library', 'lists', 'user-1', 'plan']],
    [['library', 'lists', 'user-1', 'history', 'pages', 'all']],
    [['library', 'counts']],
    [['notifications', 'unread-count']],
  ])('keeps %j on the device', (queryKey) => {
    expect(isPersistedQuery(cachedQuery(queryKey))).toBe(true);
  });

  it.each([
    [['library', 'save-status', 'media-1']],
    [['notifications', 'list']],
    [['catalog', 'trending']],
    [['library']],
  ])('leaves %j in memory only', (queryKey) => {
    expect(isPersistedQuery(cachedQuery(queryKey))).toBe(false);
  });

  it('skips a query that has no data yet', () => {
    const client = new QueryClient();
    const queryKey: QueryKey = ['library', 'counts'];
    const query = client.getQueryCache().build(client, { queryKey });

    expect(isPersistedQuery(query)).toBe(false);
  });
});

describe('deviceQueryPersister', () => {
  beforeEach(() => jest.clearAllMocks());

  it('restores the kept cache while the user holds tokens', async () => {
    hasTokens.mockReturnValue(true);
    (get as jest.Mock).mockResolvedValue(persistedClient);

    await expect(deviceQueryPersister.restoreClient()).resolves.toBe(persistedClient);
    expect(del).not.toHaveBeenCalled();
  });

  it('drops the kept cache when nobody is signed in', async () => {
    hasTokens.mockReturnValue(false);

    await expect(deviceQueryPersister.restoreClient()).resolves.toBeUndefined();
    expect(get).not.toHaveBeenCalled();
    expect(del).toHaveBeenCalledWith('ratingo-query-cache');
  });

  it('warns instead of failing when the device refuses to store', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const error = new DOMException('quota', 'QuotaExceededError');
    (set as jest.Mock).mockRejectedValue(error);

    await expect(deviceQueryPersister.persistClient(persistedClient)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('Could not keep the library on this device', { error });
    warn.mockRestore();
  });
});

describe('keepPersistedQueriesInMemory', () => {
  it('holds persisted queries as long as the device keeps them', () => {
    const client = new QueryClient();

    keepPersistedQueriesInMemory(client);

    expect(client.getQueryDefaults(['library', 'lists', 'user-1', 'plan']).gcTime).toBe(KEPT_FOR_MS);
    expect(client.getQueryDefaults(['notifications', 'unread-count']).gcTime).toBe(KEPT_FOR_MS);
    expect(client.getQueryDefaults(['library', 'save-status', 'media-1']).gcTime).toBeUndefined();
  });
});
