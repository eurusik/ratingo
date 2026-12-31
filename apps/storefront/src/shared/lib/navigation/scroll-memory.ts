import { reportNavigationStep } from '@ratingo/ui/motion';
import { currentEntryKey } from './browser-navigation';
import { currentVisitNumber } from './route-commit';

const RAIL_MEMORY_ATTRIBUTE = 'data-rail-memory';

const scrollByLocation = new Map<string, number>();
const scrollByVisit = new Map<string, number>();
const railScrollByLocation = new Map<string, number>();
const railScrollByVisit = new Map<string, number>();

export function currentLocationKey(): string {
  return window.location.pathname + window.location.search;
}

function currentVisitKey(): string {
  return currentEntryKey() ?? `${currentVisitNumber()}:${currentLocationKey()}`;
}

function railMemoryKey(place: string, railKey: string): string {
  return `${place}#${railKey}`;
}

export function railMemoryMarker(railKey: string) {
  return { [RAIL_MEMORY_ATTRIBUTE]: railKey };
}

function rememberRailPositions(): void {
  for (const rail of document.querySelectorAll<HTMLElement>(`[${RAIL_MEMORY_ATTRIBUTE}]`)) {
    if (rail.checkVisibility?.() === false) continue;
    const railKey = rail.getAttribute(RAIL_MEMORY_ATTRIBUTE) ?? '';
    railScrollByLocation.set(railMemoryKey(currentLocationKey(), railKey), rail.scrollLeft);
    railScrollByVisit.set(railMemoryKey(currentVisitKey(), railKey), rail.scrollLeft);
  }
}

export function rememberWindowScroll(): void {
  scrollByLocation.set(currentLocationKey(), window.scrollY);
  scrollByVisit.set(currentVisitKey(), window.scrollY);
}

export function rememberScroll(): void {
  rememberWindowScroll();
  rememberRailPositions();
}

function takeRemembered(memory: Map<string, number>, key: string): number | undefined {
  const remembered = memory.get(key);
  memory.delete(key);
  return remembered;
}

const SCROLL_RESTORING_ATTRIBUTE = 'data-scroll-restoring';
const SCROLL_RESTORING_FRAMES = 3;

function markScrollRestoring(): void {
  const root = document.documentElement;
  root.setAttribute(SCROLL_RESTORING_ATTRIBUTE, '');
  let framesLeft = SCROLL_RESTORING_FRAMES;
  const countDown = () => {
    framesLeft -= 1;
    if (framesLeft > 0) requestAnimationFrame(countDown);
    else root.removeAttribute(SCROLL_RESTORING_ATTRIBUTE);
  };
  requestAnimationFrame(countDown);
}

export function takeRememberedScroll(locationKey: string): number | undefined {
  return takeRemembered(scrollByLocation, locationKey);
}

export function restoreRememberedScroll(): void {
  const rememberedY = takeRemembered(scrollByVisit, currentVisitKey());
  if (rememberedY === undefined) return;
  markScrollRestoring();
  window.scrollTo(0, rememberedY);
  reportNavigationStep('scroll-restored', { y: rememberedY });
}

export function restoreRememberedRailScroll(rail: HTMLElement, railKey: string): void {
  const rememberedX =
    takeRemembered(railScrollByVisit, railMemoryKey(currentVisitKey(), railKey)) ??
    takeRemembered(railScrollByLocation, railMemoryKey(currentLocationKey(), railKey));
  if (rememberedX !== undefined) rail.scrollLeft = rememberedX;
}
