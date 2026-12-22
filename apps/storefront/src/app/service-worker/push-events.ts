import { notificationIn, toPushBanner, urlOnSite, type PushBanner } from './push-banner';

const BANNER_ICON = '/icons/icon-192.png';
const STATUS_BAR_ICON = '/icons/badge-96.png';

interface DeclarativePushEvent extends PushEvent {
  readonly notification?: Notification | null;
}

function receivedNotification(event: DeclarativePushEvent): unknown {
  if (!event.data) return event.notification;
  try {
    return notificationIn(event.data.json());
  } catch (error) {
    console.error('Reading a push message failed', { error });
    return undefined;
  }
}

async function closeReplaced(registration: ServiceWorkerRegistration, tag: string): Promise<void> {
  const replaced = await registration.getNotifications({ tag });
  replaced.forEach((notification) => notification.close());
}

async function showBanner(worker: ServiceWorkerGlobalScope, banner: PushBanner): Promise<void> {
  const { registration } = worker;
  if (banner.tag) await closeReplaced(registration, banner.tag).catch(() => undefined);
  await registration.showNotification(banner.title, {
    body: banner.body,
    tag: banner.tag,
    lang: banner.lang,
    renotify: banner.tag !== undefined,
    icon: BANNER_ICON,
    badge: STATUS_BAR_ICON,
    data: { url: banner.url },
  } as NotificationOptions);
}

async function countOnIcon(worker: ServiceWorkerGlobalScope, count: number | null): Promise<void> {
  if (count === null || !('setAppBadge' in worker.navigator)) return;
  await worker.navigator.setAppBadge(count).catch(() => undefined);
}

async function openPage(worker: ServiceWorkerGlobalScope, url: string): Promise<void> {
  const windows = await worker.clients.matchAll({ type: 'window' });
  const opened = windows.find(({ focused }) => focused) ?? windows[0];
  if (!opened) {
    await worker.clients.openWindow(url);
    return;
  }
  const focused = await opened.focus().catch(() => opened);
  try {
    await focused.navigate(url);
  } catch {
    await worker.clients.openWindow(url);
  }
}

export function handlePushEvents(worker: ServiceWorkerGlobalScope): void {
  const { origin } = worker.location;

  worker.addEventListener('push', (event) => {
    const banner = toPushBanner(receivedNotification(event), origin);
    event.waitUntil(
      Promise.all([showBanner(worker, banner), countOnIcon(worker, banner.unreadCount)]),
    );
  });

  worker.addEventListener('notificationclick', (event) => {
    const { notification } = event;
    const data = notification.data as { url?: unknown } | null;
    notification.close();
    event.waitUntil(openPage(worker, urlOnSite(data?.url, origin)));
  });
}
