'use client';

import { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { reportNavigationStep } from '@ratingo/ui/motion';
import { markVisit, markedVisitNumber } from './visit-mark';

const listeners = new Set<() => void>();
const visitedPaths: string[] = [];
const PENDING_ARRIVAL_TTL_MS = 2000;
const TAB_ARRIVAL_ATTRIBUTE = 'data-tab-arrival';
const TAB_ARRIVAL_MS = 320;

interface RouteArrival {
  scrollY?: number;
}

let nextArrival: RouteArrival | null = null;
let traversedPath: string | null = null;
let committedVisitNumber = 0;
let pendingArrivalTimer: ReturnType<typeof setTimeout> | undefined;
let fadeInTimer: ReturnType<typeof setTimeout> | undefined;

export function arriveOnNextRouteCommit(arrival: RouteArrival): void {
  nextArrival = arrival;
  clearTimeout(pendingArrivalTimer);
  pendingArrivalTimer = setTimeout(() => {
    nextArrival = null;
  }, PENDING_ARRIVAL_TTL_MS);
}

export function fadeInOnNextRouteCommit(): void {
  arriveOnNextRouteCommit({});
}

function arrive({ scrollY }: RouteArrival): void {
  if (scrollY !== undefined) window.scrollTo(0, scrollY);
  reportNavigationStep('tab-arrival', { scrollY });
  const root = document.documentElement;
  root.setAttribute(TAB_ARRIVAL_ATTRIBUTE, '');
  clearTimeout(fadeInTimer);
  fadeInTimer = setTimeout(() => root.removeAttribute(TAB_ARRIVAL_ATTRIBUTE), TAB_ARRIVAL_MS);
}

function pathOfVisit(visitNumber: number): string | undefined {
  return visitedPaths[visitNumber - 1];
}

function visitNumberOf(pathname: string): number {
  const marked = markedVisitNumber();
  if (marked !== null && pathOfVisit(marked) === pathname) return marked;
  if (pathOfVisit(committedVisitNumber) === pathname) return committedVisitNumber;
  const earlierPaths = visitedPaths.slice(0, committedVisitNumber);
  const earlierVisit = traversedPath === pathname ? earlierPaths.lastIndexOf(pathname) : -1;
  return earlierVisit === -1 ? committedVisitNumber + 1 : earlierVisit + 1;
}

function recordVisit(pathname: string): void {
  const visitNumber = visitNumberOf(pathname);
  if (pathOfVisit(visitNumber) !== pathname) {
    visitedPaths.length = visitNumber - 1;
    visitedPaths.push(pathname);
  }
  committedVisitNumber = visitNumber;
  traversedPath = null;
  markVisit(visitNumber);
}

export function currentVisitNumber(): number {
  return visitNumberOf(window.location.pathname);
}

function rememberTraversedPath(): void {
  traversedPath = window.location.pathname;
}

export function hasPreviousRoute(): boolean {
  return committedVisitNumber > 1;
}

export function previousRoutePath(): string | undefined {
  return pathOfVisit(committedVisitNumber - 1);
}

export function replaceCurrentVisit(href: string): void {
  if (committedVisitNumber === 0) return;
  visitedPaths[committedVisitNumber - 1] = new URL(href, window.location.origin).pathname;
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

  useEffect(() => {
    window.addEventListener('popstate', rememberTraversedPath, { capture: true });
    return () => window.removeEventListener('popstate', rememberTraversedPath, { capture: true });
  }, []);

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
