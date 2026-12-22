import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { MS_PER_SECOND } from '@/common/constants';
import { FeatureDisabledException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import webPushConfig from '@/config/web-push.config';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  MAX_PUSH_DEVICES_PER_USER,
  type PushDeviceRegistration,
} from '@/modules/user-actions/domain/push/push-device.entity';
import {
  PUSH_DEVICE_REPOSITORY,
  type IPushDeviceRepository,
} from '@/modules/user-actions/domain/push/push-device.repository.interface';

const PRESENCE_WRITE_INTERVAL_SECONDS = 30;

@Injectable()
export class PushDevicesService {
  private readonly logger = new Logger(PushDevicesService.name);

  constructor(
    @Inject(webPushConfig.KEY) private readonly config: ConfigType<typeof webPushConfig>,
    @Inject(PUSH_DEVICE_REPOSITORY) private readonly devices: IPushDeviceRepository,
    @Inject(CLOCK_PORT) private readonly clock: IClockPort,
  ) {}

  publicKey(): string | null {
    return this.config.vapid?.publicKey ?? null;
  }

  async register(
    userId: string,
    sessionId: string | null,
    registration: PushDeviceRegistration,
  ): Promise<void> {
    if (!this.config.vapid) throw new FeatureDisabledException('Web push is not configured');
    const isRegistered =
      sessionId !== null &&
      (await this.devices.registerForLiveSession(
        { userId, sessionId },
        registration,
        this.clock.now(),
      ));
    if (!isRegistered) throw new UnauthorizedException('The session has ended');
    const dropped = await this.devices.keepNewest(userId, MAX_PUSH_DEVICES_PER_USER);
    if (dropped > 0) this.logger.log({ message: 'push.devices.dropped_oldest', userId, dropped });
  }

  async remove(userId: string, endpoint: string): Promise<boolean> {
    return this.devices.remove(userId, endpoint);
  }

  async markActive(userId: string): Promise<void> {
    if (!this.config.vapid) return;
    const now = this.clock.now();
    try {
      await this.devices.markActive(
        userId,
        now,
        new Date(now.getTime() - PRESENCE_WRITE_INTERVAL_SECONDS * MS_PER_SECOND),
      );
    } catch (error) {
      this.logger.warn({
        message: 'push.presence.not_saved',
        userId,
        reason: errorMessage(error),
      });
    }
  }
}
