import { NAV_FORWARD_TRANSITION, runNavigationTransition } from '@ratingo/ui/motion';
import { hasOverlayOnScreen, whenClosingOverlaysAreGone } from './closing-overlays';
import { waitForRouteCommit } from './route-commit';
import { rememberScroll } from './scroll-memory';

interface ForwardNavigationOptions {
  keepScroll?: boolean;
}

let isWaitingForOverlay = false;

async function commitAtPageTop(): Promise<void> {
  await waitForRouteCommit();
  window.scrollTo(0, 0);
}

function pushForward(navigate: () => void, keepScroll: boolean): Promise<void> {
  rememberScroll();
  return runNavigationTransition(
    [NAV_FORWARD_TRANSITION],
    navigate,
    keepScroll ? waitForRouteCommit : commitAtPageTop,
  );
}

export async function navigateForward(
  navigate: () => void,
  { keepScroll = false }: ForwardNavigationOptions = {},
): Promise<void> {
  if (isWaitingForOverlay) return;
  if (!hasOverlayOnScreen()) return pushForward(navigate, keepScroll);

  isWaitingForOverlay = true;
  await whenClosingOverlaysAreGone();
  isWaitingForOverlay = false;
  return pushForward(navigate, keepScroll);
}
