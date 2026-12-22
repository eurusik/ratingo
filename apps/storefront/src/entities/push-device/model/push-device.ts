import { pushApi, type PushDeviceRegistration } from '@/shared/api';
import { SERVICE_WORKER_ENABLED } from '@/shared/config';
import type { Locale } from '@/shared/i18n';
import { currentSubscription, subscribeBrowser } from './browser-subscription';
import { pushOwner } from './push-owner';
import { pushState, type PushState } from './push-state';
import { installGap, supportsPush } from './push-support';

export interface PushAccount {
  userId: string;
  publicKey: string | null;
  locale: Locale;
}

export type TurnOnResult = 'on' | 'dismissed' | 'blocked' | 'offline' | 'failed';

const OFF: PushState = { status: 'off', isLost: false };
const LOST: PushState = { status: 'off', isLost: true };

let latestCheck = 0;

function registrationOf(subscription: PushSubscription, locale: Locale): PushDeviceRegistration {
  const { keys } = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    p256dh: keys?.p256dh ?? '',
    auth: keys?.auth ?? '',
    origin: window.location.origin,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale,
  };
}

async function unsubscribeBrowser(): Promise<void> {
  try {
    await (await currentSubscription())?.unsubscribe();
  } catch (error) {
    console.error('Unsubscribing this device from push failed', { error });
  }
}

async function connect({ publicKey, locale }: PushAccount): Promise<void> {
  if (!publicKey) return;
  const subscription = await subscribeBrowser(publicKey);
  await pushApi.register(registrationOf(subscription, locale));
}

async function reconnect(account: PushAccount): Promise<PushState> {
  const hadSubscription = (await currentSubscription()) !== null;
  try {
    await connect(account);
    return { status: 'on' };
  } catch (error) {
    console.error('Refreshing the push device failed', { error });
    return hadSubscription ? { status: 'on' } : LOST;
  }
}

async function stateOf(account: PushAccount): Promise<PushState> {
  if (!account.publicKey) return { status: 'unavailable' };
  const gap = installGap();
  if (gap) return { status: 'needs-install', gap };
  if (!SERVICE_WORKER_ENABLED || !supportsPush()) return { status: 'unavailable' };

  const isOwner = pushOwner.read() === account.userId;
  if (Notification.permission === 'granted' && isOwner) return reconnect(account);
  if (!isOwner) {
    pushOwner.clear();
    await unsubscribeBrowser();
  }
  if (Notification.permission === 'denied') return { status: 'blocked' };
  return isOwner ? LOST : OFF;
}

export async function checkPushDevice(account: PushAccount): Promise<void> {
  if (pushState.read().status === 'turning-on') return;
  const check = ++latestCheck;
  const next = await stateOf(account);
  if (check === latestCheck) pushState.write(next);
}

function settle(result: TurnOnResult, state: PushState): TurnOnResult {
  pushState.write(state);
  return result;
}

export async function turnPushOn(account: PushAccount): Promise<TurnOnResult> {
  if (!navigator.onLine) return 'offline';
  const check = ++latestCheck;
  pushState.write({ status: 'turning-on' });

  try {
    const permission = await Notification.requestPermission();
    if (check !== latestCheck) return 'dismissed';
    if (permission === 'denied') return settle('blocked', { status: 'blocked' });
    if (permission === 'default') return settle('dismissed', OFF);

    await connect(account);
    if (check !== latestCheck) {
      await unsubscribeBrowser();
      return 'dismissed';
    }
    pushOwner.write(account.userId);
    return settle('on', { status: 'on' });
  } catch (error) {
    console.error('Turning push on failed', { error });
    if (check !== latestCheck) return 'dismissed';
    await unsubscribeBrowser();
    return settle('failed', OFF);
  }
}

export async function turnPushOff(): Promise<void> {
  latestCheck++;
  pushOwner.clear();
  pushState.write(OFF);
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return;
  const { endpoint } = subscription;
  await Promise.all([
    unsubscribeBrowser(),
    pushApi.remove(endpoint).catch((error: unknown) => {
      console.error('Removing the push device failed', { error });
    }),
  ]);
}

export async function forgetPushDevice(): Promise<void> {
  latestCheck++;
  pushState.forget();
  if (pushOwner.read() === null) return;
  pushOwner.clear();
  if (supportsPush()) await unsubscribeBrowser();
}
