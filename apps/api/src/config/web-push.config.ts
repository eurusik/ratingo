import { registerAs } from '@nestjs/config';

const PUBLIC_KEY_BYTES = 65;
const PRIVATE_KEY_BYTES = 32;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const SUBJECT = /^(mailto:\S+@\S+|https:\/\/\S+)$/;

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface WebPushConfig {
  vapid: VapidKeys | null;
  disabledReason: string | null;
}

function isKeyOfSize(key: string, bytes: number): boolean {
  return BASE64URL.test(key) && Buffer.from(key, 'base64url').length === bytes;
}

function disabled(disabledReason: string | null): WebPushConfig {
  return { vapid: null, disabledReason };
}

export function resolveWebPushConfig(env: NodeJS.ProcessEnv): WebPushConfig {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? '';
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? '';
  const subject = env.VAPID_SUBJECT?.trim() ?? '';

  if (!publicKey && !privateKey && !subject) return disabled(null);
  if (!isKeyOfSize(publicKey, PUBLIC_KEY_BYTES)) {
    return disabled('VAPID_PUBLIC_KEY is missing or malformed');
  }
  if (!isKeyOfSize(privateKey, PRIVATE_KEY_BYTES)) {
    return disabled('VAPID_PRIVATE_KEY is missing or malformed');
  }
  if (!SUBJECT.test(subject)) {
    return disabled('VAPID_SUBJECT is not a mailto: or https: address');
  }
  return { vapid: { publicKey, privateKey, subject }, disabledReason: null };
}

export default registerAs('webPush', (): WebPushConfig => resolveWebPushConfig(process.env));
