'use client';

import { useTrueAfterHydration } from './after-hydration';

const STANDALONE_DISPLAY_QUERY = '(display-mode: standalone)';
const IOS_DEVICE = /iPhone|iPad|iPod/;
const ANDROID_DEVICE = /Android/;
const IOS_VERSION = /(?:OS |Version\/)(\d+)[._](\d+)/;
const IN_APP_BROWSER = /FBAN|FBAV|Instagram|Telegram|Twitter|Line\/|TikTok|musical_ly|Viber/i;
const REAL_BROWSER = /Safari\//;

interface IosNavigator extends Navigator {
  standalone?: boolean;
}

const isTouchMac = () => navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

export function isIosDevice(): boolean {
  return IOS_DEVICE.test(navigator.userAgent) || isTouchMac();
}

export function isIpad(): boolean {
  return navigator.userAgent.includes('iPad') || isTouchMac();
}

export function isAndroidDevice(): boolean {
  return ANDROID_DEVICE.test(navigator.userAgent);
}

export function isStandaloneApp(): boolean {
  const isHomeScreenApp = (navigator as IosNavigator).standalone === true;
  return isHomeScreenApp || window.matchMedia(STANDALONE_DISPLAY_QUERY).matches;
}

export function isInAppBrowser(): boolean {
  const { userAgent } = navigator;
  return IN_APP_BROWSER.test(userAgent) || !REAL_BROWSER.test(userAgent);
}

export function isIosOlderThan(major: number, minor: number): boolean {
  const version = IOS_VERSION.exec(navigator.userAgent);
  if (!version) return false;
  const [installedMajor, installedMinor] = [Number(version[1]), Number(version[2])];
  return installedMajor < major || (installedMajor === major && installedMinor < minor);
}

export const isInstalledIosApp = () => isIosDevice() && isStandaloneApp();

export function useIsInstalledIosApp(): boolean {
  return useTrueAfterHydration(isInstalledIosApp);
}
