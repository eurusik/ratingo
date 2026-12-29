import { NAV_FORWARD_TRANSITION, runNavigationTransition } from '@ratingo/ui/motion';
import { hasSheetOnScreen, whenClosingSheetsAreGone } from './closing-sheets';
import { waitForRouteCommit } from './route-commit';
import { rememberScroll } from './scroll-memory';

interface ForwardNavigationOptions {
  keepScroll?: boolean;
}

let isWaitingForSheet = false;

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
  if (isWaitingForSheet) return;
  if (!hasSheetOnScreen()) return pushForward(navigate, keepScroll);

  isWaitingForSheet = true;
  await whenClosingSheetsAreGone();
  isWaitingForSheet = false;
  return pushForward(navigate, keepScroll);
}
