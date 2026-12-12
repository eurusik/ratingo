export interface RevealGeometry {
  scrollTop: number;
  maxScrollTop: number;
  viewportHeight: number;
  headerHeight: number;
  bottomInset: number;
  rowTop: number;
  rowHeight: number;
}

interface NextEpisode {
  seasonNumber: number;
  number: number;
}

export function revealTarget(
  next: NextEpisode | undefined,
  shownSeason: number,
  isResolving: boolean,
): NextEpisode | undefined {
  if (isResolving || !next || next.seasonNumber !== shownSeason) return undefined;
  return next;
}

const ANCHOR_RATIO = 0.3;
const MIN_TRAVEL_PX = 1;

export function nextRevealTop({
  scrollTop,
  maxScrollTop,
  viewportHeight,
  headerHeight,
  bottomInset,
  rowTop,
  rowHeight,
}: RevealGeometry): number | undefined {
  const visibleTop = headerHeight;
  const visibleBottom = viewportHeight - bottomInset;
  const isVisible = rowTop >= visibleTop && rowTop + rowHeight <= visibleBottom;
  if (isVisible) return undefined;
  const anchor = visibleTop + (visibleBottom - visibleTop) * ANCHOR_RATIO;
  const target = Math.min(maxScrollTop, Math.max(0, scrollTop + rowTop - anchor));
  return Math.abs(target - scrollTop) < MIN_TRAVEL_PX ? undefined : Math.round(target);
}
