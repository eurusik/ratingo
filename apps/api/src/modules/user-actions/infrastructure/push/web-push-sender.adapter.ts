import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { generateRequestDetails } from 'web-push';

import { MS_PER_SECOND } from '@/common/constants';
import { FeatureDisabledException } from '@/common/exceptions';
import {
  type FetchFailure,
  HttpError,
  ResilientHttpClient,
} from '@/common/http/resilient-http.client';
import { errorMessage } from '@/common/utils/error.utils';
import webPushConfig from '@/config/web-push.config';
import type { PushDevice } from '@/modules/user-actions/domain/push/push-device.entity';
import { isPushServiceEndpoint } from '@/modules/user-actions/domain/push/push-endpoint.policy';
import {
  type IPushSenderPort,
  PUSH_OUTCOME,
  type PushDelivery,
  type PushMessage,
} from '@/modules/user-actions/domain/push/push-sender.port';

const ATTEMPT_TIMEOUT_SECONDS = 10;
const TOTAL_TIME_SECONDS = 20;
const PUSH_REQUEST_LIMITS = {
  maxRetries: 2,
  baseDelayMs: MS_PER_SECOND,
  timeoutMs: ATTEMPT_TIMEOUT_SECONDS * MS_PER_SECOND,
  maxTotalTimeMs: TOTAL_TIME_SECONDS * MS_PER_SECOND,
};
const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;
const HIDDEN_ENDPOINT = '<push endpoint>';

function toFailedDelivery({ error }: FetchFailure): PushDelivery {
  if (!(error instanceof HttpError)) {
    return { outcome: PUSH_OUTCOME.FAILED, reason: errorMessage(error) };
  }
  if (error.status === HTTP_NOT_FOUND || error.status === HTTP_GONE) {
    return { outcome: PUSH_OUTCOME.GONE };
  }
  return { outcome: PUSH_OUTCOME.FAILED, reason: `HTTP ${error.status}` };
}

@Injectable()
export class WebPushSenderAdapter implements IPushSenderPort {
  private readonly http = new ResilientHttpClient(PUSH_REQUEST_LIMITS, () => HIDDEN_ENDPOINT);

  constructor(
    @Inject(webPushConfig.KEY) private readonly config: ConfigType<typeof webPushConfig>,
  ) {}

  async send(device: PushDevice, message: PushMessage): Promise<PushDelivery> {
    if (!isPushServiceEndpoint(device.endpoint)) return { outcome: PUSH_OUTCOME.GONE };
    try {
      const result = await this.http.send(device.endpoint, this.requestOf(device, message));
      return result.success ? { outcome: PUSH_OUTCOME.SENT } : toFailedDelivery(result);
    } catch (error) {
      return { outcome: PUSH_OUTCOME.FAILED, reason: errorMessage(error) };
    }
  }

  private requestOf(device: PushDevice, message: PushMessage): RequestInit {
    const { vapid } = this.config;
    if (!vapid) throw new FeatureDisabledException('Web push is not configured');
    const { method, headers, body } = generateRequestDetails(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      message.body,
      {
        TTL: message.ttlSeconds,
        topic: message.topic,
        urgency: 'normal',
        vapidDetails: vapid,
      },
    );
    return {
      method,
      headers: Object.fromEntries(
        Object.entries(headers).map(([name, value]) => [name, String(value)]),
      ),
      body: new Uint8Array(body),
      redirect: 'manual',
    };
  }
}
