export interface ServiceAccount {
  uid?: number;
  gid?: number;
}

const DEFAULT_SERVICE_ID = 1000;
const ROOT_UID = 0;
const LOWEST_SERVICE_ID = 1;

export class InvalidServiceIdError extends RangeError {
  constructor(value: string) {
    super(`expected a positive numeric user or group id, got "${value}"`);
    this.name = 'InvalidServiceIdError';
  }
}

export const parseServiceId = (value: string | undefined, fallback: number): number => {
  if (value === undefined || value.trim() === '') return fallback;
  const id = Number(value);
  if (!Number.isInteger(id) || id < LOWEST_SERVICE_ID) throw new InvalidServiceIdError(value);
  return id;
};

export const serviceAccountFor = (
  currentUid: number | undefined,
  env: Readonly<Record<string, string | undefined>>,
): ServiceAccount => {
  if (currentUid !== ROOT_UID) return {};
  const uid = parseServiceId(env.RATINGO_UID, DEFAULT_SERVICE_ID);
  return { uid, gid: parseServiceId(env.RATINGO_GID, uid) };
};
