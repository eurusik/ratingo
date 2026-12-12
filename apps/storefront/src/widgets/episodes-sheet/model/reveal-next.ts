export interface RevealGeometry {
  scrollTop: number;
  maxScrollTop: number;
  viewportHeight: number;
  headerHeight: number;
  bottomInset: number;
  rowTop: number;
  rowHeight: number;
}

interface EpisodeNumbers {
  seasonNumber: number;
  number: number;
}

interface SeasonEpisodes {
  number: number;
  episodes: readonly EpisodeNumbers[];
}

export function episodeIndexIn(
  season: SeasonEpisodes,
  episode: EpisodeNumbers | undefined,
): number | undefined {
  if (!episode || episode.seasonNumber !== season.number) return undefined;
  const index = season.episodes.findIndex((candidate) => candidate.number === episode.number);
  return index === -1 ? undefined : index;
}

const ANCHOR_RATIO = 0.3;
const MIN_TRAVEL_PX = 1;
const FAR_JUMP_SCREENS = 2;

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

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
  const target = clamp(scrollTop + rowTop - anchor, maxScrollTop);
  return hasTravel(scrollTop, target) ? Math.round(target) : undefined;
}

export function hasTravel(from: number, to: number): boolean {
  return Math.abs(to - from) >= MIN_TRAVEL_PX;
}

export function centeredTop(
  rowStart: number,
  rowHeight: number,
  viewportHeight: number,
  maxScrollTop: number,
): number {
  return Math.round(clamp(rowStart - (viewportHeight - rowHeight) / 2, maxScrollTop));
}

export function pinnedTop(rowStart: number, offset: number, maxScrollTop: number): number {
  return Math.round(clamp(rowStart - offset, maxScrollTop));
}

export function farJumpStart(from: number, to: number, viewportHeight: number): number | undefined {
  const distance = to - from;
  if (Math.abs(distance) <= viewportHeight * FAR_JUMP_SCREENS) return undefined;
  return to - Math.sign(distance) * viewportHeight;
}

export type RowPlacement = 'above' | 'below';

export function rowPlacement({
  viewportHeight,
  headerHeight,
  bottomInset,
  rowTop,
  rowHeight,
}: Omit<RevealGeometry, 'scrollTop' | 'maxScrollTop'>): RowPlacement | undefined {
  if (rowTop + rowHeight <= headerHeight) return 'above';
  if (rowTop >= viewportHeight - bottomInset) return 'below';
  return undefined;
}

export type JumpDirection = 'up' | 'down' | 'back' | 'forward';

export function jumpDirection(
  next: EpisodeNumbers | undefined,
  shownSeason: number,
  placement: RowPlacement | undefined,
): JumpDirection | undefined {
  if (!next) return undefined;
  if (next.seasonNumber !== shownSeason) {
    return next.seasonNumber > shownSeason ? 'forward' : 'back';
  }
  if (placement === 'above') return 'up';
  if (placement === 'below') return 'down';
  return undefined;
}
