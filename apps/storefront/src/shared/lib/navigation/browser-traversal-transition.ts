'use client';

import { useEffect } from 'react';
import {
  NAV_FORWARD_TRANSITION,
  browserMayHaveAnimated,
  isProgrammaticBackPending,
  runNavigationTransition,
} from '@ratingo/ui/motion';
import { runReturnTransition } from './back-navigation';
import {
  browserNavigation,
  currentEntryKey,
  type BrowserNavigateEvent,
} from './browser-navigation';
import { isPushedEntry } from './pushed-entries';
import { waitForRouteCommit } from './route-commit';
import { restoreRememberedScroll } from './scroll-memory';

interface Traversal {
  leavingPath: string;
  isBack: boolean;
}

function traversalToAnimate(event: BrowserNavigateEvent): Traversal | null {
  if (event.navigationType !== 'traverse' || !event.canIntercept) return null;
  if (event.hasUAVisualTransition !== false || isProgrammaticBackPending()) return null;
  const leavingPath = window.location.pathname;
  if (new URL(event.destination.url).pathname === leavingPath) return null;
  const currentIndex = browserNavigation()?.currentEntry?.index ?? 0;
  const isBack = event.destination.index < currentIndex;
  const upperEntryKey = isBack ? currentEntryKey() : event.destination.key;
  return isPushedEntry(upperEntryKey) ? { leavingPath, isBack } : null;
}

function runTraversal({ leavingPath, isBack }: Traversal, traverse: () => void): Promise<void> {
  if (isBack) return runReturnTransition(leavingPath, traverse);
  return runNavigationTransition([NAV_FORWARD_TRANSITION], traverse, async () => {
    await waitForRouteCommit();
    restoreRememberedScroll();
  });
}

export function BrowserTraversalTransition(): null {
  useEffect(() => {
    const navigation = browserNavigation();
    if (!navigation) return;
    let upcoming: Traversal | null = null;
    let held: PopStateEvent | null = null;

    const release = () => {
      const state: unknown = held?.state;
      held = null;
      window.dispatchEvent(new PopStateEvent('popstate', { state }));
    };
    const onNavigate = (event: Event) => {
      const navigateEvent = event as BrowserNavigateEvent;
      upcoming = traversalToAnimate(navigateEvent);
      if (upcoming) navigateEvent.intercept({ scroll: 'manual', focusReset: 'manual' });
    };
    const onPopState = (event: PopStateEvent) => {
      const traversal = browserMayHaveAnimated(event) ? null : upcoming;
      upcoming = null;
      if (!held && !traversal) return;
      event.stopImmediatePropagation();
      const isWaitingToRun = held !== null;
      held = event;
      if (!isWaitingToRun && traversal) void runTraversal(traversal, release);
    };

    navigation.addEventListener('navigate', onNavigate);
    window.addEventListener('popstate', onPopState, { capture: true });
    return () => {
      navigation.removeEventListener('navigate', onNavigate);
      window.removeEventListener('popstate', onPopState, { capture: true });
    };
  }, []);

  return null;
}
