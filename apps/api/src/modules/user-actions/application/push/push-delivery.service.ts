import { setTimeout as sleep } from 'node:timers/promises';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { chunksOf } from '@/common/utils/array.utils';
import { errorMessage } from '@/common/utils/error.utils';
import pushDeliveryConfig from '@/config/push-delivery.config';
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
  mayBeWronglyGone,
  NEW_DEVICE_RESEND_DELAYS_MS,
} from '@/modules/user-actions/domain/push/push-gone.policy';
import {
  bannerOfClaimed,
  type DuePush,
  freshSince,
  planPushes,
  receivesBanner,
} from '@/modules/user-actions/domain/push/push-plan.policy';
import {
  type IPushSenderPort,
  PUSH_OUTCOME,
  PUSH_SENDER_PORT,
  type PushDelivery,
  type PushMessage,
} from '@/modules/user-actions/domain/push/push-sender.port';

import { NotificationsService } from '../notifications.service';

import { toPushMessage } from './push-message';

const RECIPIENTS_AT_ONCE = 10;

interface DeviceDelivery extends PushDelivery {
  device: PushDevice;
}

function countOf(deliveries: readonly PushDelivery[], outcome: PushDelivery['outcome']): number {
  return deliveries.filter((delivery) => delivery.outcome === outcome).length;
}

@Injectable()
export class PushDeliveryService {
  private readonly logger = new Logger(PushDeliveryService.name);

  constructor(
    @Inject(webPushConfig.KEY) private readonly config: ConfigType<typeof webPushConfig>,
    @Inject(pushDeliveryConfig.KEY)
    private readonly timing: ConfigType<typeof pushDeliveryConfig>,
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
    const duePushes = planPushes(recipient, this.clock.now(), this.timing.replyWaitMinutes);
    if (duePushes.length === 0) return [];
    try {
      const { unreadCount } = await this.notifications.getUnreadSummary(recipient.userId);
      const deliveries = await Promise.all(
        duePushes.map((push) => this.deliverPush(recipient, push, unreadCount)),
      );
      return deliveries.flat();
    } catch (error) {
      this.reportFailure(recipient, error);
      return [];
    }
  }

  private async deliverPush(
    recipient: PushRecipient,
    push: DuePush,
    unreadCount: number,
  ): Promise<DeviceDelivery[]> {
    try {
      const claimedIds = await this.candidates.claim(push.notificationIds, this.clock.now());
      if (claimedIds.length === 0) return [];

      const banner = bannerOfClaimed(push, claimedIds);
      return await Promise.all(
        recipient.devices
          .filter((device) => receivesBanner(device, banner))
          .map((device) => this.sendTo(device, banner, unreadCount)),
      );
    } catch (error) {
      this.reportFailure(recipient, error);
      return [];
    }
  }

  private reportFailure({ userId }: PushRecipient, error: unknown): void {
    this.logger.error({ message: 'push.recipient.failed', userId, reason: errorMessage(error) });
  }

  private async sendTo(
    device: PushDevice,
    banner: PushBanner,
    unreadCount: number,
  ): Promise<DeviceDelivery> {
    const message = toPushMessage(banner, device, unreadCount, this.clock.now());
    const delivery = await this.sender.send(device, message);
    const isDoubtful =
      delivery.outcome === PUSH_OUTCOME.GONE && mayBeWronglyGone(device, this.clock.now());
    return { device, ...(isDoubtful ? await this.resend(device, message) : delivery) };
  }

  private async resend(device: PushDevice, message: PushMessage): Promise<PushDelivery> {
    for (const delayMs of NEW_DEVICE_RESEND_DELAYS_MS) {
      await sleep(delayMs);
      const delivery = await this.sender.send(device, message);
      if (delivery.outcome !== PUSH_OUTCOME.GONE) return delivery;
    }
    return { outcome: PUSH_OUTCOME.GONE };
  }

  private async forgetGoneDevices(deliveries: readonly DeviceDelivery[]): Promise<void> {
    const now = this.clock.now();
    const gone = deliveries.filter(
      ({ outcome, device }) => outcome === PUSH_OUTCOME.GONE && !mayBeWronglyGone(device, now),
    );
    await this.devices.removeByIds([...new Set(gone.map(({ device }) => device.id))]);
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
