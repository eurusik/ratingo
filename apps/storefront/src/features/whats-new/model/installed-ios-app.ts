'use client';

import { useSyncExternalStore } from 'react';
import { isStandaloneApp } from '@/shared/lib';

const IOS_DEVICE = /iPhone|iPad|iPod/;

function isIosDevice(): boolean {
  const isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return IOS_DEVICE.test(navigator.userAgent) || isTouchMac;
}

const subscribeToNothing = () => () => {};
const readIsInstalledIosApp = () => isIosDevice() && isStandaloneApp();
const readServerIsInstalledIosApp = () => false;

export function useIsInstalledIosApp(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    readIsInstalledIosApp,
    readServerIsInstalledIosApp,
  );
}
