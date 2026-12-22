import type { PushDeviceOwner, PushDeviceRegistration } from './push-device.entity';

export const PUSH_DEVICE_REPOSITORY = Symbol('PUSH_DEVICE_REPOSITORY');

export interface IPushDeviceRepository {
  registerForLiveSession(
    owner: PushDeviceOwner,
    registration: PushDeviceRegistration,
    now: Date,
  ): Promise<boolean>;
  keepNewest(userId: string, limit: number): Promise<number>;
  remove(userId: string, endpoint: string): Promise<boolean>;
  removeByIds(deviceIds: string[]): Promise<void>;
  markActive(userId: string, now: Date, unlessSince: Date): Promise<void>;
}
