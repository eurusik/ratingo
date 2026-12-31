import { flushSync } from 'react-dom';
import { browserMayHaveAnimated } from '../motion/browser-animated-traversal';

const DEPTH_KEY = 'overlayDepth';
const RELEASE_TIMEOUT_MS = 500;

const wantedByOverlay = new Map<string, number>();
const backHandlers: Array<() => void> = [];
const releaseWaiters = new Set<() => void>();
let writtenDepth = 0;
let homePath = '';
let traversedDistance = 0;
let isListening = false;
let isSteppingBack = false;
let isShownByBrowser = false;
const overlayTraversals = new WeakSet<Event>();

function wantedDepth(): number {
  return [...wantedByOverlay.values()].reduce((total, entries) => total + entries, 0);
}

function depthOf(state: unknown): number {
  if (typeof state !== 'object' || state === null) return 0;
  const depth = (state as Record<string, unknown>)[DEPTH_KEY];
  return typeof depth === 'number' ? depth : 0;
}

function stateWithDepth(depth: number): Record<string, unknown> {
  const state: unknown = window.history.state;
  return { ...(typeof state === 'object' ? state : {}), [DEPTH_KEY]: depth };
}

function isTraversing(): boolean {
  return traversedDistance !== 0;
}

function hasLeftHome(): boolean {
  return writtenDepth > 0 && window.location.pathname !== homePath;
}

function isBetweenOverlayEntries(event: PopStateEvent): boolean {
  return !hasLeftHome() && (writtenDepth > 0 || depthOf(event.state) > 0);
}

function notifyReleased(): void {
  if (isTraversing() || writtenDepth > wantedDepth()) return;
  releaseWaiters.forEach((resolve) => resolve());
  releaseWaiters.clear();
}

function writeMissingEntries(): void {
  if (isTraversing() || isSteppingBack) return;
  const wanted = wantedDepth();
  if (writtenDepth >= wanted) return;
  homePath = window.location.pathname;
  if (depthOf(window.history.state) !== writtenDepth) {
    window.history.replaceState(stateWithDepth(writtenDepth), '');
  }
  while (writtenDepth < wanted) {
    writtenDepth += 1;
    window.history.pushState(stateWithDepth(writtenDepth), '');
  }
}

function traverse(distance: number): void {
  traversedDistance = distance;
  window.history.go(distance);
}

function returnToHeldEntry(leftDepth: number): void {
  const missing = Math.min(wantedDepth(), leftDepth) - writtenDepth;
  if (missing > 0) traverse(missing);
}

function dropExtraEntries(): void {
  if (hasLeftHome()) writtenDepth = 0;
  const extra = writtenDepth - wantedDepth();
  if (!isTraversing() && extra > 0) traverse(-extra);
  notifyReleased();
}

function stepBack(browserHasShownIt: boolean): void {
  isSteppingBack = true;
  isShownByBrowser = browserHasShownIt;
  try {
    flushSync(() => backHandlers.at(-1)?.());
  } finally {
    isShownByBrowser = false;
    isSteppingBack = false;
  }
}

function onPopState(event: PopStateEvent): void {
  if (isBetweenOverlayEntries(event)) overlayTraversals.add(event);
  const reachedDepth = depthOf(event.state);
  const leftDepth = writtenDepth;
  const ownDistance = traversedDistance;
  traversedDistance = 0;
  if (hasLeftHome()) {
    writtenDepth = 0;
    notifyReleased();
    return;
  }
  writtenDepth = reachedDepth;
  homePath = window.location.pathname;
  if (ownDistance === 0 && reachedDepth < leftDepth) {
    stepBack(browserMayHaveAnimated(event));
    returnToHeldEntry(leftDepth);
  } else if (ownDistance <= 0) {
    writeMissingEntries();
  }
  dropExtraEntries();
}

function listen(): void {
  if (isListening) return;
  isListening = true;
  window.addEventListener('popstate', onPopState);
}

export function keepBackEntries(overlay: string, entries: number): () => void {
  listen();
  wantedByOverlay.set(overlay, entries);
  writeMissingEntries();
  queueMicrotask(dropExtraEntries);
  return () => {
    wantedByOverlay.delete(overlay);
    queueMicrotask(dropExtraEntries);
  };
}

export function isOverlayTraversal(event: PopStateEvent): boolean {
  return overlayTraversals.has(event) || isBetweenOverlayEntries(event);
}

export function isBackShownByBrowser(): boolean {
  return isShownByBrowser;
}

export function handleBackEntry(handler: () => void): () => void {
  backHandlers.push(handler);
  return () => {
    backHandlers.splice(backHandlers.indexOf(handler), 1);
  };
}

export async function whenBackEntriesAreReleased(): Promise<void> {
  if (!isTraversing() && writtenDepth <= wantedDepth()) return;
  await new Promise<void>((resolve) => {
    releaseWaiters.add(resolve);
    setTimeout(resolve, RELEASE_TIMEOUT_MS);
  });
}
