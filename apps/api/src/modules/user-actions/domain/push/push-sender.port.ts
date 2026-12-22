import type { PushDevice } from './push-device.entity';

export const PUSH_SENDER_PORT = Symbol('PUSH_SENDER_PORT');

export const PUSH_OUTCOME = {
  SENT: 'sent',
  GONE: 'gone',
  FAILED: 'failed',
} as const;

export interface PushDelivery {
  outcome: (typeof PUSH_OUTCOME)[keyof typeof PUSH_OUTCOME];
  reason?: string;
}

export interface PushMessage {
  body: string;
  topic: string;
  ttlSeconds: number;
}

export interface IPushSenderPort {
  send(device: PushDevice, message: PushMessage): Promise<PushDelivery>;
}
