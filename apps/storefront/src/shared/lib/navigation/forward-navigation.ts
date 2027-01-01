import { NAV_FORWARD_TRANSITION, runNavigationTransition } from '@ratingo/ui/motion';
import { whenBackEntriesAreReleased } from '@ratingo/ui/overlay';
import { hasOverlayOnScreen, whenClosingOverlaysAreGone } from './closing-overlays';
import { afterNextPaint } from './next-paint';
import { rememberPushedEntry } from './pushed-entries';
import { waitForRouteCommit } from './route-commit';
import { rememberScroll } from './scroll-memory';

interface ForwardNavigationOptions {
  keepScroll?: boolean;
  tapEffect?: void | Promise<void>;
}

let isWaiting = false;

export function isForwardNavigationWaiting(): boolean {
  return isWaiting;
}

async function commitPushedScreen(): Promise<void> {
  await waitForRouteCommit();
  rememberPushedEntry();
}

async function commitAtPageTop(): Promise<void> {
  await commitPushedScreen();
  window.scrollTo(0, 0);
}

function pushForward(navigate: () => void, keepScroll: boolean): Promise<void> {
  rememberScroll();
  return runNavigationTransition(
    [NAV_FORWARD_TRANSITION],
    navigate,
    keepScroll ? commitPushedScreen : commitAtPageTop,
  );
}

export async function navigateForward(
  navigate: () => void,
  { keepScroll = false, tapEffect }: ForwardNavigationOptions = {},
): Promise<void> {
  if (isWaiting) return;
  const hasOverlay = hasOverlayOnScreen();
  if (!hasOverlay && !tapEffect) return pushForward(navigate, keepScroll);

  isWaiting = true;
  await Promise.all([
    hasOverlay ? whenClosingOverlaysAreGone() : undefined,
    tapEffect?.then(afterNextPaint, afterNextPaint),
  ]);
  if (hasOverlay) await whenBackEntriesAreReleased();
  isWaiting = false;
  return pushForward(navigate, keepScroll);
}
