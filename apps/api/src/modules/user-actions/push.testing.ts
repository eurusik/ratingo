import { MS_PER_MINUTE } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';

import { NOTIFICATION_TRIGGER } from './domain/entities/user-notification.entity';
import type { PushCandidate, PushReply, PushTitle } from './domain/push/push-candidate.entity';
import { PUSH_LOCALE, type PushDevice } from './domain/push/push-device.entity';

const SETTLED_MINUTES = 15;

export const NOON_IN_KYIV = new Date('2026-12-22T10:00:00Z');

export function minutesBefore(now: Date, minutes: number): Date {
  return new Date(now.getTime() - minutes * MS_PER_MINUTE);
}

export function timeOnThatDay(time: string): Date {
  return new Date(`2026-12-22T${time}:00Z`);
}

export function pushTitle(slug: string, overrides: Partial<PushTitle> = {}): PushTitle {
  return { id: slug, type: MediaType.SHOW, slug, title: slug, englishTitle: null, ...overrides };
}

export const ANDOR = pushTitle('andor', { title: 'Андор', englishTitle: 'Andor' });

export function pushDevice(overrides: Partial<PushDevice> = {}): PushDevice {
  const longAgo = new Date('2026-12-01T00:00:00Z');
  return {
    id: 'phone',
    endpoint: 'https://fcm.googleapis.com/fcm/send/phone',
    p256dh: 'p',
    auth: 'a',
    origin: 'https://ratingo.test',
    timezone: 'Europe/Kyiv',
    locale: PUSH_LOCALE.UK,
    createdAt: longAgo,
    lastSeenAt: longAgo,
    activeAt: longAgo,
    ...overrides,
  };
}

let sequence = 0;

export function pushCandidate(overrides: Partial<PushCandidate> = {}): PushCandidate {
  sequence += 1;
  return {
    id: `notification-${sequence}`,
    trigger: NOTIFICATION_TRIGGER.NEW_EPISODE,
    payload: { episodeKey: 'S2E8' },
    createdAt: minutesBefore(NOON_IN_KYIV, SETTLED_MINUTES),
    handledAt: null,
    title: ANDOR,
    reply: null,
    ...overrides,
  };
}

export function replyCandidate(
  reply: Partial<PushReply> = {},
  overrides: Partial<PushCandidate> = {},
): PushCandidate {
  sequence += 1;
  return pushCandidate({
    trigger: NOTIFICATION_TRIGGER.REVIEW_REPLY,
    payload: null,
    createdAt: minutesBefore(NOON_IN_KYIV, 1),
    reply: {
      reviewId: 'review-1',
      replyId: `reply-${sequence}`,
      content: 'Дякую, після твого відгуку дала йому шанс',
      hasSpoiler: false,
      actorId: 'sofiia',
      actorUsername: 'sofiia',
      ...reply,
    },
    ...overrides,
  });
}
