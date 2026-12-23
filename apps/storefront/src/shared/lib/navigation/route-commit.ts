'use client';

import { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { reportNavigationStep } from '@ratingo/ui/motion';

const listeners = new Set<() => void>();
const visitedPaths: string[] = [];
const PENDING_ARRIVAL_TTL_MS = 2000;
const TAB_ARRIVAL_ATTRIBUTE = 'data-tab-arrival';
const TAB_ARRIVAL_MS = 320;

interface RouteArrival {
  scrollY: number;
  fadesIn: boolean;
}

let nextArrival: RouteArrival | null = null;
let pendingArrivalTimer: ReturnType<typeof setTimeout> | undefined;
let fadeInTimer: ReturnType<typeof setTimeout> | undefined;

export function arriveOnNextRouteCommit(arrival: RouteArrival): void {
  nextArrival = arrival;
  clearTimeout(pendingArrivalTimer);
  pendingArrivalTimer = setTimeout(() => {
    nextArrival = null;
  }, PENDING_ARRIVAL_TTL_MS);
}

function arrive({ scrollY, fadesIn }: RouteArrival): void {
  window.scrollTo(0, scrollY);
  reportNavigationStep('tab-arrival', { scrollY, fadesIn });
  if (!fadesIn) return;
  const root = document.documentElement;
  root.setAttribute(TAB_ARRIVAL_ATTRIBUTE, '');
  clearTimeout(fadeInTimer);
  fadeInTimer = setTimeout(() => root.removeAttribute(TAB_ARRIVAL_ATTRIBUTE), TAB_ARRIVAL_MS);
}

function recordVisit(pathname: string): void {
  if (visitedPaths.at(-1) === pathname) return;
  const isReturnToPrevious = visitedPaths.at(-2) === pathname;
  if (isReturnToPrevious) visitedPaths.pop();
  else visitedPaths.push(pathname);
}

export function hasPreviousRoute(): boolean {
  return visitedPaths.length > 1;
}

export function previousRoutePath(): string | undefined {
  return visitedPaths.at(-2);
}

export function replaceCurrentVisit(href: string): void {
  visitedPaths.splice(-1, 1, new URL(href, window.location.origin).pathname);
}

export function waitForRouteCommit(): Promise<void> {
  return new Promise((resolve) => {
    const listener = () => {
      listeners.delete(listener);
      resolve();
    };
    listeners.add(listener);
  });
}

export function RouteCommitSignal(): null {
  const pathname = usePathname();

  useLayoutEffect(() => {
    if (nextArrival === null) return;
    arrive(nextArrival);
    nextArrival = null;
  }, [pathname]);

  useEffect(() => {
    if (pathname !== null) recordVisit(pathname);
    reportNavigationStep('route-commit', { pathname, waiting: listeners.size });
    [...listeners].forEach((listener) => listener());
  }, [pathname]);

  return null;
}
