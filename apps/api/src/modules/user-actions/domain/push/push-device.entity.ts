export const PUSH_LOCALE = { UK: 'uk', EN: 'en' } as const;

export type PushLocale = (typeof PUSH_LOCALE)[keyof typeof PUSH_LOCALE];

export const PUSH_LOCALES: readonly PushLocale[] = Object.values(PUSH_LOCALE);

export const MAX_PUSH_DEVICES_PER_USER = 10;

export interface PushDeviceOwner {
  userId: string;
  sessionId: string;
}

export interface PushDeviceRegistration {
  endpoint: string;
  p256dh: string;
  auth: string;
  origin: string;
  timezone: string;
  locale: PushLocale;
}

export interface PushDevice extends PushDeviceRegistration {
  id: string;
  createdAt: Date;
  lastSeenAt: Date;
  activeAt: Date;
}
