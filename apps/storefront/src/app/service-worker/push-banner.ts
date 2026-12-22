import { BRAND_NAME, NOTIFICATIONS_ROUTE } from '@/shared/config';

export interface PushBanner {
  title: string;
  body: string;
  tag?: string;
  lang?: string;
  url: string;
  unreadCount: number | null;
}

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null;

const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

function countOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

export function urlOnSite(value: unknown, origin: string): string {
  const fallback = new URL(NOTIFICATIONS_ROUTE, origin);
  try {
    const url = new URL(textOf(value) ?? NOTIFICATIONS_ROUTE, origin);
    return url.origin === origin ? url.href : fallback.href;
  } catch {
    return fallback.href;
  }
}

export function toPushBanner(notification: unknown, origin: string): PushBanner {
  const fields = isFields(notification) ? notification : {};
  const data = isFields(fields.data) ? fields.data : {};
  return {
    title: textOf(fields.title) ?? BRAND_NAME,
    body: textOf(fields.body) ?? '',
    tag: textOf(fields.tag),
    lang: textOf(fields.lang),
    url: urlOnSite(fields.navigate, origin),
    unreadCount: countOf(data.unreadCount),
  };
}

export function notificationIn(message: unknown): unknown {
  return isFields(message) ? message.notification : undefined;
}
