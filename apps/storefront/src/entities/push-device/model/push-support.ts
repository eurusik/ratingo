import { isInAppBrowser, isIosDevice, isIosOlderThan, isStandaloneApp } from '@/shared/lib';

export type InstallGap = 'browser' | 'in-app' | 'old-ios';

const FIRST_IOS_WITH_PUSH = [16, 4] as const;

export function supportsPush(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function installGap(): InstallGap | null {
  if (!isIosDevice() || supportsPush()) return null;
  if (isIosOlderThan(...FIRST_IOS_WITH_PUSH)) return 'old-ios';
  if (isStandaloneApp()) return null;
  return isInAppBrowser() ? 'in-app' : 'browser';
}
