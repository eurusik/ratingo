import { reportNavigationStep } from '@ratingo/ui/motion';
import type { TitleNames } from '../format/original-title';
import { SHARED_ART_SCOPE, SHARED_ART_SOURCE } from './shared-art-markers';

const SCOPE_SELECTOR = `[${Object.keys(SHARED_ART_SCOPE)[0]}]`;
const SOURCE_SELECTOR = `[${Object.keys(SHARED_ART_SOURCE)[0]}]`;
const ACTIVE_ATTRIBUTE = 'data-shared-art-active';

export type ArrivingTitle = Omit<TitleNames, 'originalLanguage'>;

interface PendingArrival {
  path: string;
  imageUrl: string | null;
  picture?: HTMLImageElement;
  title: ArrivingTitle | null;
}

let currentlyActiveArt: HTMLElement | null = null;
let pendingArrival: PendingArrival | null = null;

function artInside(link: Element): HTMLElement | null {
  const scope = link.closest(SCOPE_SELECTOR) ?? link;
  return scope.querySelector<HTMLElement>(SOURCE_SELECTOR);
}

function isOnScreen(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 0 &&
    rect.top < window.innerHeight &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  );
}

function activate(art: HTMLElement | null): HTMLElement | null {
  currentlyActiveArt?.removeAttribute(ACTIVE_ATTRIBUTE);
  art?.setAttribute(ACTIVE_ATTRIBUTE, '');
  currentlyActiveArt = art;
  return art;
}

export function releaseSharedArt(art: HTMLElement | null): void {
  if (!art || art !== currentlyActiveArt) return;
  activate(null);
}

export function nameArtOfLink(link: Element, title?: string): HTMLElement | null {
  const art = activate(artInside(link));
  const href = link.getAttribute('href');
  const path = href ? new URL(href, window.location.origin).pathname : null;
  const imageUrl = art?.querySelector('img')?.currentSrc || null;
  const arrivingTitle = title?.trim() ? { title: title.trim() } : null;
  pendingArrival =
    path && (imageUrl || arrivingTitle) ? { path, imageUrl, title: arrivingTitle } : null;
  reportNavigationStep('shared-art-forward', {
    path,
    hasArt: art !== null,
    hasImage: Boolean(imageUrl),
  });
  return art;
}

export function pendingArtImageFor(path: string): string | null {
  return pendingArrival?.path === path ? pendingArrival.imageUrl : null;
}

function pictureOf(imageUrl: string): HTMLImageElement {
  const picture = new Image();
  picture.alt = '';
  picture.decoding = 'sync';
  picture.className = 'size-full object-cover';
  picture.src = imageUrl;
  return picture;
}

export function pendingArtPictureFor(path: string): HTMLImageElement | null {
  if (pendingArrival?.path !== path || !pendingArrival.imageUrl) return null;
  pendingArrival.picture ??= pictureOf(pendingArrival.imageUrl);
  return pendingArrival.picture;
}

export function rememberArrivingTitle(path: string, arriving: ArrivingTitle): void {
  const title = arriving.title.trim();
  pendingArrival = title ? { path, imageUrl: null, title: { ...arriving, title } } : null;
}

export function pendingTitleFor(path: string): ArrivingTitle | null {
  return pendingArrival?.path === path ? pendingArrival.title : null;
}

export function nameArtLinkingTo(pathname: string): HTMLElement | null {
  const path = CSS.escape(pathname);
  const links = document.querySelectorAll(`a[href="${path}"], a[href^="${path}?"]`);
  const art = [...links].map(artInside).find((candidate) => candidate && isOnScreen(candidate));
  reportNavigationStep('shared-art-back', { pathname, links: links.length, hasArt: Boolean(art) });
  return activate(art ?? null);
}
