import { QueryClient, type QueryKey } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { del, get, set } from 'idb-keyval';
import { tokenStorage, userSnapshot } from '@ratingo/web-core/auth';
import {
  deviceQueryPersister,
  isPersistedQuery,
  keepPersistedQueriesInMemory,
  queryPersistOptions,
} from './query-persistence';

jest.mock('idb-keyval', () => ({ get: jest.fn(), set: jest.fn(), del: jest.fn() }));
jest.mock('@ratingo/web-core/auth', () => ({
  tokenStorage: { hasTokens: jest.fn() },
  userSnapshot: { read: jest.fn() },
}));

const hasTokens = tokenStorage.hasTokens as jest.Mock;
const rememberedUser = userSnapshot.read as jest.Mock;

const KEPT_FOR_MS = 7 * 24 * 60 * 60 * 1000;

const persistedClient = {
  timestamp: 1,
  buster: 'build',
  clientState: { queries: [], mutations: [] },
} as PersistedClient;

const EMPTY_COUNTS = {
  watching: 0,
  paused: 0,
  dropped: 0,
  completed: 0,
  caughtUp: 0,
  forLater: 0,
  considering: 0,
};

function cachedQuery(queryKey: QueryKey, data: unknown = { data: [] }) {
  const client = new QueryClient();
  client.setQueryData(queryKey, data);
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
    [['library', 'lists', 'user-1', 'plan', 'search', 'dune']],
    [['library', 'lists', 'user-1', 'history', 'pages', 'all', 'search', 'інтер']],
  ])('leaves %j in memory only', (queryKey) => {
    expect(isPersistedQuery(cachedQuery(queryKey))).toBe(false);
  });

  it('leaves counts of an empty library to the network, so a new library is never assumed', () => {
    expect(isPersistedQuery(cachedQuery(['library', 'counts'], EMPTY_COUNTS))).toBe(false);
    expect(
      isPersistedQuery(cachedQuery(['library', 'counts'], { ...EMPTY_COUNTS, forLater: 2 })),
    ).toBe(true);
  });

  it('skips a query that has no data yet', () => {
    const client = new QueryClient();
    const queryKey: QueryKey = ['library', 'counts'];
    const query = client.getQueryCache().build(client, { queryKey });

    expect(isPersistedQuery(query)).toBe(false);
  });
});

function signedInAs(id: string | null) {
  hasTokens.mockReturnValue(true);
  rememberedUser.mockReturnValue(id === null ? null : { id });
}

function keptFor(ownerId: string | null) {
  (get as jest.Mock).mockResolvedValue({ ownerId, client: persistedClient });
}

describe('deviceQueryPersister', () => {
  beforeEach(() => jest.clearAllMocks());

  it('restores the kept cache for the user who owns it', async () => {
    signedInAs('user-1');
    keptFor('user-1');

    await expect(deviceQueryPersister.restoreClient()).resolves.toBe(persistedClient);
    expect(del).not.toHaveBeenCalled();
  });

  it('labels the kept cache with the signed-in user', async () => {
    signedInAs('user-1');

    await deviceQueryPersister.persistClient(persistedClient);

    expect(set).toHaveBeenCalledWith('ratingo-query-cache', {
      ownerId: 'user-1',
      client: persistedClient,
    });
  });

  it.each([
    ['another user', 'user-2'],
    ['nobody known', null],
  ])('drops a kept cache that belongs to %s', async (_, ownerId) => {
    signedInAs('user-1');
    keptFor(ownerId);

    await expect(deviceQueryPersister.restoreClient()).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith('ratingo-query-cache');
  });

  it('restores nothing while the signed-in user is unknown', async () => {
    signedInAs(null);

    await expect(deviceQueryPersister.restoreClient()).resolves.toBeUndefined();
    expect(get).not.toHaveBeenCalled();
  });

  it('drops the kept cache when nobody is signed in', async () => {
    hasTokens.mockReturnValue(false);

    await expect(deviceQueryPersister.restoreClient()).resolves.toBeUndefined();
    expect(get).not.toHaveBeenCalled();
    expect(del).toHaveBeenCalledWith('ratingo-query-cache');
  });

  it('drops the kept cache when the user signs out while it is being read', async () => {
    signedInAs('user-1');
    keptFor('user-1');
    hasTokens.mockReturnValueOnce(true).mockReturnValue(false);

    await expect(deviceQueryPersister.restoreClient()).resolves.toBeUndefined();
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

    expect(client.getQueryDefaults(['library', 'lists', 'user-1', 'plan']).gcTime).toBe(
      KEPT_FOR_MS,
    );
    expect(client.getQueryDefaults(['notifications', 'unread-count']).gcTime).toBe(KEPT_FOR_MS);
    expect(client.getQueryDefaults(['library', 'save-status', 'media-1']).gcTime).toBeUndefined();
  });
});

describe('queryPersistOptions', () => {
  it('never keeps mutations, whose variables can hold passwords', () => {
    const client = new QueryClient();
    const mutation = client.getMutationCache().build<unknown, Error, unknown, unknown>(client, {
      mutationFn: async () => null,
    });

    expect(queryPersistOptions.dehydrateOptions?.shouldDehydrateMutation?.(mutation)).toBe(false);
  });
});
