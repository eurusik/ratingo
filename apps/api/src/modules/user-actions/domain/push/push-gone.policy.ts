import { MS_PER_MINUTE, MS_PER_SECOND } from '@/common/constants';

import type { PushDevice } from './push-device.entity';

const NEW_DEVICE_MINUTES = 10;

const RESEND_AFTER_SECONDS = { FIRST: 3, SECOND: 10 } as const;

export const NEW_DEVICE_RESEND_DELAYS_MS: readonly number[] = Object.values(
  RESEND_AFTER_SECONDS,
).map((seconds) => seconds * MS_PER_SECOND);

export function mayBeWronglyGone({ createdAt }: Pick<PushDevice, 'createdAt'>, now: Date): boolean {
  return now.getTime() - createdAt.getTime() < NEW_DEVICE_MINUTES * MS_PER_MINUTE;
}
