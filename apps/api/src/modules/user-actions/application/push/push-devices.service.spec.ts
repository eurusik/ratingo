import { UnauthorizedException } from '@nestjs/common';

import { FeatureDisabledException } from '@/common/exceptions';

import {
  MAX_PUSH_DEVICES_PER_USER,
  PUSH_LOCALE,
  type PushDeviceRegistration,
} from '@/modules/user-actions/domain/push/push-device.entity';

import { PushDevicesService } from './push-devices.service';

const NOW = new Date('2026-12-22T10:00:00Z');
const REGISTRATION: PushDeviceRegistration = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  p256dh: 'p',
  auth: 'a',
  origin: 'https://ratingo.test',
  timezone: 'Europe/Kyiv',
  locale: PUSH_LOCALE.UK,
};

function setup({ enabled = true } = {}) {
  const devices = {
    registerForLiveSession: jest.fn().mockResolvedValue(true),
    keepNewest: jest.fn().mockResolvedValue(0),
    remove: jest.fn().mockResolvedValue(true),
    removeByIds: jest.fn(),
    markActive: jest.fn().mockResolvedValue(undefined),
  };
  const vapid = { publicKey: 'public', privateKey: 'private', subject: 'https://ratingo.test' };
  const service = new PushDevicesService(
    { vapid: enabled ? vapid : null, disabledReason: null },
    devices,
    { now: () => NOW },
  );
  return { service, devices };
}

describe('PushDevicesService', () => {
  it('registers a device and caps how many one person keeps', async () => {
    const { service, devices } = setup();
    await service.register('u1', 's1', REGISTRATION);
    expect(devices.registerForLiveSession).toHaveBeenCalledWith(
      { userId: 'u1', sessionId: 's1' },
      REGISTRATION,
      NOW,
    );
    expect(devices.keepNewest).toHaveBeenCalledWith('u1', MAX_PUSH_DEVICES_PER_USER);
  });

  it('refuses a device whose session has ended or is unknown', async () => {
    const { service, devices } = setup();
    await expect(service.register('u1', null, REGISTRATION)).rejects.toThrow(UnauthorizedException);
    devices.registerForLiveSession.mockResolvedValue(false);
    await expect(service.register('u1', 's1', REGISTRATION)).rejects.toThrow(UnauthorizedException);
    expect(devices.keepNewest).not.toHaveBeenCalled();
  });

  it('shows no key, stores no device and writes no presence without server keys', async () => {
    const { service, devices } = setup({ enabled: false });
    expect(service.publicKey()).toBeNull();
    await expect(service.register('u1', 's1', REGISTRATION)).rejects.toThrow(
      FeatureDisabledException,
    );
    await service.markActive('u1');
    expect(devices.registerForLiveSession).not.toHaveBeenCalled();
    expect(devices.markActive).not.toHaveBeenCalled();
  });

  it('never fails the unread count because presence was not saved', async () => {
    const { service, devices } = setup();
    devices.markActive.mockRejectedValue(new Error('db down'));
    await expect(service.markActive('u1')).resolves.toBeUndefined();
  });

  it('writes presence at most twice a minute', async () => {
    const { service, devices } = setup();
    await service.markActive('u1');
    expect(devices.markActive).toHaveBeenCalledWith('u1', NOW, new Date('2026-12-22T09:59:30Z'));
  });
});
