import { allowOwnMotion } from '@ratingo/ui/motion';
import { isForwardNavigationWaiting } from './forward-navigation';
import { arriveOnNextRouteCommit } from './route-commit';
import { currentLocationKey, rememberScroll, takeRememberedScroll } from './scroll-memory';

const ANDROID = /Android/i;

const placeBySection = new Map<string, string>();

export function rememberTabPlace(section: string): void {
  placeBySection.set(section, currentLocationKey());
}

export function tabPlace(section: string, fallback: string): string {
  return placeBySection.get(section) ?? fallback;
}

export function navigateToTab(target: string, navigate: () => void): void {
  if (isForwardNavigationWaiting()) return;
  allowOwnMotion();
  rememberScroll();
  arriveOnNextRouteCommit({
    scrollY: takeRememberedScroll(target) ?? 0,
    fadesIn: ANDROID.test(navigator.userAgent),
  });
  navigate();
}
