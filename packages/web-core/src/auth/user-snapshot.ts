import type { MeDto } from './auth.client';

const USER_SNAPSHOT_KEY = 'ratingo_user';

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function looksLikeUser(value: unknown): value is MeDto {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { id?: unknown }).id === 'string'
  );
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function withStorage<T>(fallback: T, access: (storage: Storage) => T): T {
  if (!isBrowser()) return fallback;
  try {
    return access(localStorage);
  } catch (error) {
    console.warn('Could not use the remembered user on this device', { error });
    return fallback;
  }
}

export const userSnapshot = {
  read(): MeDto | null {
    return withStorage(null, (storage) => {
      const raw = storage.getItem(USER_SNAPSHOT_KEY);
      if (raw === null) return null;
      const value = parse(raw);
      return looksLikeUser(value) ? value : null;
    });
  },

  write(user: MeDto): void {
    withStorage(undefined, (storage) => storage.setItem(USER_SNAPSHOT_KEY, JSON.stringify(user)));
  },

  clear(): void {
    withStorage(undefined, (storage) => storage.removeItem(USER_SNAPSHOT_KEY));
  },
};
