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

function returnThroughHistory(router: BackRouter): Promise<void> {
  const leavingPath = window.location.pathname;
  let returningArt: HTMLElement | null = null;
  markProgrammaticBack();
  return runNavigationTransition(
    [NAV_BACK_TRANSITION],
    () => router.back(),
    async () => {
      await waitForRouteCommit();
      restoreRememberedScroll();
      returningArt = nameArtLinkingTo(leavingPath);
    },
  ).finally(() => releaseSharedArt(returningArt));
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
