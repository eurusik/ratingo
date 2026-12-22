import { Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { chunksOf } from '@/common/utils/array.utils';
import { errorMessage } from '@/common/utils/error.utils';
import webPushConfig from '@/config/web-push.config';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import type { PushBanner } from '@/modules/user-actions/domain/push/push-banner';
import type { PushRecipient } from '@/modules/user-actions/domain/push/push-candidate.entity';
import {
  type IPushCandidateRepository,
  PUSH_CANDIDATE_REPOSITORY,
} from '@/modules/user-actions/domain/push/push-candidate.repository.interface';
import type { PushDevice } from '@/modules/user-actions/domain/push/push-device.entity';
import {
  type IPushDeviceRepository,
  PUSH_DEVICE_REPOSITORY,
} from '@/modules/user-actions/domain/push/push-device.repository.interface';
import {
  freshSince,
  planPushBanners,
  receivesBanner,
} from '@/modules/user-actions/domain/push/push-plan.policy';
import {
  type IPushSenderPort,
  PUSH_OUTCOME,
  PUSH_SENDER_PORT,
  type PushDelivery,
} from '@/modules/user-actions/domain/push/push-sender.port';

import { NotificationsService } from '../notifications.service';

import { toPushMessage } from './push-message';

const RECIPIENTS_AT_ONCE = 10;

interface DeviceDelivery extends PushDelivery {
  deviceId: string;
}

function countOf(deliveries: readonly PushDelivery[], outcome: PushDelivery['outcome']): number {
  return deliveries.filter((delivery) => delivery.outcome === outcome).length;
}

@Injectable()
export class PushDeliveryService {
  private readonly logger = new Logger(PushDeliveryService.name);

  constructor(
    @Inject(webPushConfig.KEY) private readonly config: ConfigType<typeof webPushConfig>,
    @Inject(PUSH_CANDIDATE_REPOSITORY) private readonly candidates: IPushCandidateRepository,
    @Inject(PUSH_DEVICE_REPOSITORY) private readonly devices: IPushDeviceRepository,
    @Inject(PUSH_SENDER_PORT) private readonly sender: IPushSenderPort,
    @Inject(CLOCK_PORT) private readonly clock: IClockPort,
    private readonly notifications: NotificationsService,
  ) {}

  async deliverDue(): Promise<void> {
    if (!this.config.vapid) return;
    const recipients = await this.candidates.findRecipients(freshSince(this.clock.now()));
    const deliveries: DeviceDelivery[] = [];
    for (const chunk of chunksOf(recipients, RECIPIENTS_AT_ONCE)) {
      const delivered = await Promise.all(chunk.map((recipient) => this.deliverTo(recipient)));
      deliveries.push(...delivered.flat());
    }
    await this.forgetGoneDevices(deliveries);
    this.report(deliveries);
  }

  private async deliverTo(recipient: PushRecipient): Promise<DeviceDelivery[]> {
    try {
      const banners = planPushBanners(recipient, this.clock.now());
      const claimed: PushBanner[] = [];
      for (const banner of banners) {
        const ids = await this.candidates.claim(banner.notificationIds, this.clock.now());
        if (ids.length > 0) claimed.push(banner);
      }
      if (claimed.length === 0) return [];

      const { unreadCount } = await this.notifications.getUnreadSummary(recipient.userId);
      const sent = await Promise.all(
        claimed.flatMap((banner) =>
          recipient.devices
            .filter((device) => receivesBanner(device, banner))
            .map((device) => this.sendTo(device, banner, unreadCount)),
        ),
      );
      return sent;
    } catch (error) {
      this.logger.error({
        message: 'push.recipient.failed',
        userId: recipient.userId,
        reason: errorMessage(error),
      });
      return [];
    }
  }

  private async sendTo(
    device: PushDevice,
    banner: PushBanner,
    unreadCount: number,
  ): Promise<DeviceDelivery> {
    const message = toPushMessage(banner, device, unreadCount, this.clock.now());
    return { deviceId: device.id, ...(await this.sender.send(device, message)) };
  }

  private async forgetGoneDevices(deliveries: readonly DeviceDelivery[]): Promise<void> {
    const gone = deliveries.filter(({ outcome }) => outcome === PUSH_OUTCOME.GONE);
    await this.devices.removeByIds([...new Set(gone.map(({ deviceId }) => deviceId))]);
  }

  private report(deliveries: readonly DeviceDelivery[]): void {
    if (deliveries.length === 0) return;
    const failed = deliveries.filter(({ outcome }) => outcome === PUSH_OUTCOME.FAILED);
    this.logger.log({
      message: 'push.delivery.completed',
      sent: countOf(deliveries, PUSH_OUTCOME.SENT),
      gone: countOf(deliveries, PUSH_OUTCOME.GONE),
      failed: failed.length,
    });
    if (failed.length > 0) {
      this.logger.error({
        message: 'push.delivery.failed',
        failed: failed.length,
        reasons: [...new Set(failed.map(({ reason }) => reason))],
      });
    }
  }
}
