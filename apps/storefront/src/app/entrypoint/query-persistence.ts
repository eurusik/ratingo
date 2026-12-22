import {
  defaultShouldDehydrateQuery,
  type Query,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import type {
  PersistedClient,
  PersistQueryClientOptions,
  Persister,
} from '@tanstack/react-query-persist-client';
import { del, get, set } from 'idb-keyval';
import { tokenStorage, userSnapshot } from '@ratingo/web-core/auth';
import {
  LIBRARY_COUNTS_KEY,
  LIBRARY_LISTS_KEY,
  isEmptyLibrary,
  isLibrarySearchKey,
} from '@/entities/library';
import { UNREAD_COUNT_KEY } from '@/entities/notification';
import { PUSH_CONFIG_KEY } from '@/entities/push-device';
import type { LibraryCounts } from '@/shared/api';
import { CLIENT_BUILD_REVISION } from '@/shared/config';

const STORE_KEY = 'ratingo-query-cache';
const KEPT_FOR_MS = 7 * 24 * 60 * 60 * 1000;

const PERSISTED_PREFIXES: readonly QueryKey[] = [
  LIBRARY_LISTS_KEY,
  LIBRARY_COUNTS_KEY,
  UNREAD_COUNT_KEY,
  PUSH_CONFIG_KEY,
];

function startsWith(key: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, index) => key[index] === part);
}

function countsAnEmptyLibrary(query: Query): boolean {
  return (
    startsWith(query.queryKey, LIBRARY_COUNTS_KEY) &&
    isEmptyLibrary(query.state.data as LibraryCounts)
  );
}

export function isPersistedQuery(query: Query): boolean {
  return (
    defaultShouldDehydrateQuery(query) &&
    PERSISTED_PREFIXES.some((prefix) => startsWith(query.queryKey, prefix)) &&
    !isLibrarySearchKey(query.queryKey) &&
    !countsAnEmptyLibrary(query)
  );
}

interface KeptCache {
  ownerId: string | null;
  client: PersistedClient;
}

function signedInUserId(): string | null {
  return tokenStorage.hasTokens() ? (userSnapshot.read()?.id ?? null) : null;
}

async function saveClient(client: PersistedClient): Promise<void> {
  try {
    await set(STORE_KEY, { ownerId: signedInUserId(), client } satisfies KeptCache);
  } catch (error) {
    console.warn('Could not keep the library on this device', { error });
  }
}

async function loadClient(): Promise<PersistedClient | undefined> {
  const kept = signedInUserId() ? await get<KeptCache>(STORE_KEY) : undefined;
  const ownerId = signedInUserId();
  if (ownerId && kept?.ownerId === ownerId) return kept.client;
  await del(STORE_KEY);
  return undefined;
}

export const deviceQueryPersister: Persister = {
  persistClient: saveClient,
  restoreClient: loadClient,
  removeClient: () => del(STORE_KEY),
};

export const queryPersistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: deviceQueryPersister,
  maxAge: KEPT_FOR_MS,
  buster: CLIENT_BUILD_REVISION,
  dehydrateOptions: {
    shouldDehydrateQuery: isPersistedQuery,
    shouldDehydrateMutation: () => false,
  },
};

export function keepPersistedQueriesInMemory(client: QueryClient): void {
  for (const prefix of PERSISTED_PREFIXES) client.setQueryDefaults(prefix, { gcTime: KEPT_FOR_MS });
}

export function warnRestoreFailed(): void {
  console.warn('Could not restore the library kept on this device; starting from the network');
}
