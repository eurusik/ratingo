import { access, chown } from 'node:fs/promises';

import { type ServiceAccount } from './service-account';

export const OWNER_ONLY_FILE = 0o600;
export const OWNER_ONLY_DIR = 0o700;

export const isMissing = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';

export const pathExists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
};

export const giveTo = async (account: ServiceAccount, path: string): Promise<void> => {
  if (account.uid !== undefined) await chown(path, account.uid, account.gid ?? account.uid);
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
