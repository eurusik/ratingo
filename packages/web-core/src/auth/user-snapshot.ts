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

export const userSnapshot = {
  read(): MeDto | null {
    if (!isBrowser()) return null;
    const raw = localStorage.getItem(USER_SNAPSHOT_KEY);
    if (raw === null) return null;
    const value = parse(raw);
    return looksLikeUser(value) ? value : null;
  },

  write(user: MeDto): void {
    if (!isBrowser()) return;
    localStorage.setItem(USER_SNAPSHOT_KEY, JSON.stringify(user));
  },

  clear(): void {
    if (!isBrowser()) return;
    localStorage.removeItem(USER_SNAPSHOT_KEY);
  },
};
