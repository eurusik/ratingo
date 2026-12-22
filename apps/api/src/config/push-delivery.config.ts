import { registerAs } from '@nestjs/config';

const DEFAULT_REPLY_WAIT_MINUTES = 1;

export interface PushDeliveryConfig {
  replyWaitMinutes: number;
}

export function resolvePushDeliveryConfig(env: NodeJS.ProcessEnv): PushDeliveryConfig {
  const replyWait = env.PUSH_REPLY_WAIT_MINUTES?.trim();
  return { replyWaitMinutes: replyWait ? Number(replyWait) : DEFAULT_REPLY_WAIT_MINUTES };
}

export default registerAs('pushDelivery', (): PushDeliveryConfig =>
  resolvePushDeliveryConfig(process.env),
);
