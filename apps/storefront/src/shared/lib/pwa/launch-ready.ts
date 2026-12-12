'use client';

import { useEffect } from 'react';

const LAUNCH_READY_ATTRIBUTE = 'data-launch-ready';
const LAUNCH_READY_EVENT = 'ratingo:launch-ready';

export function LaunchReadySignal() {
  useEffect(() => {
    document.documentElement.setAttribute(LAUNCH_READY_ATTRIBUTE, '');
    document.dispatchEvent(new Event(LAUNCH_READY_EVENT));
  }, []);

  return null;
}

export function whenLaunchReady(onReady: () => void): () => void {
  if (document.documentElement.hasAttribute(LAUNCH_READY_ATTRIBUTE)) {
    onReady();
    return () => {};
  }
  document.addEventListener(LAUNCH_READY_EVENT, onReady, { once: true });
  return () => document.removeEventListener(LAUNCH_READY_EVENT, onReady);
}
