import {
  NAV_BACK_TRANSITION,
  markProgrammaticBack,
  runNavigationTransition,
} from '@ratingo/ui/motion';
import {
  hasPreviousRoute,
  previousRoutePath,
  replaceCurrentVisit,
  waitForRouteCommit,
} from './route-commit';
import { restoreRememberedScroll } from './scroll-memory';
import { nameArtLinkingTo, releaseSharedArt } from './shared-art';

interface BackRouter {
  back: () => void;
  replace: (href: string) => void;
}

interface BackNavigationOptions {
  returnsOnlyToFallback?: boolean;
}

function canReturnTo(
  fallbackHref: string,
  { returnsOnlyToFallback = false }: BackNavigationOptions = {},
): boolean {
  return returnsOnlyToFallback ? previousRoutePath() === fallbackHref : hasPreviousRoute();
}

export function runReturnTransition(leavingPath: string, goBack: () => void): Promise<void> {
  let returningArt: HTMLElement | null = null;
  return runNavigationTransition([NAV_BACK_TRANSITION], goBack, async () => {
    await waitForRouteCommit();
    restoreRememberedScroll();
    returningArt = nameArtLinkingTo(leavingPath);
  }).finally(() => releaseSharedArt(returningArt));
}

function returnThroughHistory(router: BackRouter): Promise<void> {
  markProgrammaticBack();
  return runReturnTransition(window.location.pathname, () => router.back());
}

async function openAtPageTop(): Promise<void> {
  await waitForRouteCommit();
  window.scrollTo(0, 0);
}

export function navigateBack(
  router: BackRouter,
  fallbackHref: string,
  options: BackNavigationOptions = {},
): Promise<void> {
  if (canReturnTo(fallbackHref, options)) return returnThroughHistory(router);
  return runNavigationTransition(
    [NAV_BACK_TRANSITION],
    () => {
      replaceCurrentVisit(fallbackHref);
      router.replace(fallbackHref);
    },
    openAtPageTop,
  );
}
