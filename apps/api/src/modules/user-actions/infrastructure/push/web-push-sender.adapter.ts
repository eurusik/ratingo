import { setTimeout as sleep } from 'node:timers/promises';

import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { sendNotification, WebPushError } from 'web-push';

import { MS_PER_SECOND } from '@/common/constants';
import { FeatureDisabledException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import webPushConfig from '@/config/web-push.config';
import type { PushDevice } from '@/modules/user-actions/domain/push/push-device.entity';
import {
  type IPushSenderPort,
  PUSH_OUTCOME,
  type PushDelivery,
  type PushMessage,
} from '@/modules/user-actions/domain/push/push-sender.port';

const REQUEST_TIMEOUT_SECONDS = 10;
const FIRST_RETRY_SECONDS = 1;
const SECOND_RETRY_SECONDS = 3;
const RETRY_DELAYS_SECONDS = [FIRST_RETRY_SECONDS, SECOND_RETRY_SECONDS];
const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;

function statusOf(error: unknown): number | null {
  return error instanceof WebPushError ? error.statusCode : null;
}

function isTemporary(error: unknown): boolean {
  const status = statusOf(error);
  return status === null || status === HTTP_TOO_MANY_REQUESTS || status >= HTTP_SERVER_ERROR;
}

function toDelivery(error: unknown): PushDelivery {
  const status = statusOf(error);
  if (status === HTTP_NOT_FOUND || status === HTTP_GONE) return { outcome: PUSH_OUTCOME.GONE };
  return {
    outcome: PUSH_OUTCOME.FAILED,
    reason: status === null ? errorMessage(error) : `HTTP ${status}`,
  };
}

@Injectable()
export class WebPushSenderAdapter implements IPushSenderPort {
  constructor(
    @Inject(webPushConfig.KEY) private readonly config: ConfigType<typeof webPushConfig>,
  ) {}

  async send(device: PushDevice, message: PushMessage): Promise<PushDelivery> {
    for (const retryDelaySeconds of [...RETRY_DELAYS_SECONDS, null]) {
      try {
        await this.request(device, message);
        return { outcome: PUSH_OUTCOME.SENT };
      } catch (error) {
        if (retryDelaySeconds === null || !isTemporary(error)) return toDelivery(error);
        await sleep(retryDelaySeconds * MS_PER_SECOND);
      }
    }
    return { outcome: PUSH_OUTCOME.FAILED, reason: 'no attempt was made' };
  }

  private async request(device: PushDevice, message: PushMessage): Promise<void> {
    const { vapid } = this.config;
    if (!vapid) throw new FeatureDisabledException('Web push is not configured');
    await sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      message.body,
      {
        TTL: message.ttlSeconds,
        topic: message.topic,
        urgency: 'normal',
        timeout: REQUEST_TIMEOUT_SECONDS * MS_PER_SECOND,
        vapidDetails: vapid,
      },
    );
  }
}
