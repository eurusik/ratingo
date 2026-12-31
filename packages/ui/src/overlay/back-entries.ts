import { flushSync } from 'react-dom';
import { browserMayHaveAnimated } from '../motion/browser-animated-traversal';

const DEPTH_KEY = 'overlayDepth';
const RELEASE_TIMEOUT_MS = 500;

const wantedByOverlay = new Map<string, number>();
const backHandlers: Array<() => void> = [];
const releaseWaiters = new Set<() => void>();
let writtenDepth = 0;
let homePath = '';
let isTraversing = false;
let isListening = false;
let isShownByBrowser = false;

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

function hasLeftHome(): boolean {
  return writtenDepth > 0 && window.location.pathname !== homePath;
}

function notifyReleased(): void {
  if (isTraversing || writtenDepth > wantedDepth()) return;
  releaseWaiters.forEach((resolve) => resolve());
  releaseWaiters.clear();
}

function writeMissingEntries(): void {
  if (isTraversing) return;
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

function traverseBack(entries: number): void {
  isTraversing = true;
  window.history.go(-entries);
}

function dropExtraEntries(): void {
  if (hasLeftHome()) writtenDepth = 0;
  const extra = writtenDepth - wantedDepth();
  if (!isTraversing && extra > 0) traverseBack(extra);
  notifyReleased();
}

function matchHistory(): void {
  writeMissingEntries();
  dropExtraEntries();
}

function stepBack(browserHasShownIt: boolean): void {
  isShownByBrowser = browserHasShownIt;
  flushSync(() => backHandlers.at(-1)?.());
  isShownByBrowser = false;
}

function onPopState(event: PopStateEvent): void {
  const reachedDepth = depthOf(event.state);
  if (hasLeftHome()) {
    isTraversing = false;
    writtenDepth = 0;
    notifyReleased();
    return;
  }
  const isOwnTraversal = isTraversing;
  const isStepBack = reachedDepth < writtenDepth;
  isTraversing = false;
  writtenDepth = reachedDepth;
  homePath = window.location.pathname;
  if (!isOwnTraversal && isStepBack) stepBack(browserMayHaveAnimated(event));
  matchHistory();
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
  if (!isTraversing && writtenDepth <= wantedDepth()) return;
  await new Promise<void>((resolve) => {
    releaseWaiters.add(resolve);
    setTimeout(resolve, RELEASE_TIMEOUT_MS);
  });
}
