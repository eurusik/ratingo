'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type RefObject,
} from 'react';
import {
  defaultRangeExtractor,
  useVirtualizer,
  type Range,
  type Rect,
  type VirtualItem,
} from '@tanstack/react-virtual';
import { EPISODE_ROW_HEIGHT_PX } from '@/entities/episode';
import { motionScrollBehavior } from '@/shared/lib';
import { pixelsOf, viewportOf } from '../lib/scroll-container';
import {
  centeredTop,
  pinnedTop,
  farJumpStart,
  hasTravel,
  nextRevealTop,
  rowPlacement,
  type RevealGeometry,
  type RowPlacement,
} from './reveal-next';

const ROW_GAP_PX = 6;
const OVERSCAN_ROWS = 10;
const SCROLL_SETTLE_MS = 250;
const INDEX_ATTRIBUTE = 'data-index';
const FOCUS_SELECTORS: Record<RowFocus, string> = {
  open: 'button:not([aria-pressed])',
  mark: 'button[aria-pressed]',
};
const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

export type RowFocus = 'open' | 'mark';

export interface LandingSpot {
  offset?: number;
  focus?: RowFocus;
}

interface EpisodeListOptions {
  listRef: RefObject<HTMLElement | null>;
  headerRef: RefObject<HTMLElement | null>;
  count: number;
  keyAt: (index: number) => string;
}

function offsetWithin(element: HTMLElement, viewport: HTMLElement): number {
  const top = element.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
  return Math.round(top + viewport.scrollTop);
}

function estimatedHeight(count: number): number {
  return Math.max(0, count * (EPISODE_ROW_HEIGHT_PX + ROW_GAP_PX) - ROW_GAP_PX);
}

function maxScrollTopOf(scroller: HTMLElement): number {
  return scroller.scrollHeight - scroller.clientHeight;
}

function withIndex(indexes: number[], extra: number | undefined): number[] {
  if (extra === undefined || indexes.includes(extra)) return indexes;
  return [...indexes, extra].sort((a, b) => a - b);
}

function rowIndexOf(target: EventTarget | null): number | undefined {
  const row = target instanceof Element ? target.closest(`[${INDEX_ATTRIBUTE}]`) : null;
  const index = Number(row?.getAttribute(INDEX_ATTRIBUTE));
  return row && Number.isInteger(index) ? index : undefined;
}

function glide(scroller: HTMLElement, top: number): void {
  const behavior = motionScrollBehavior();
  const start = farJumpStart(scroller.scrollTop, top, scroller.clientHeight);
  if (behavior === 'smooth' && start !== undefined) scroller.scrollTop = start;
  scroller.scrollTo({ top, behavior });
}

export function useEpisodeList({ listRef, headerRef, count, keyAt }: EpisodeListOptions) {
  const [viewport, setViewport] = useState<HTMLElement>();
  const [viewportRect, setViewportRect] = useState<Rect>();
  const [scrollMargin, setScrollMargin] = useState<number>();
  const [hasUserScrolled, setHasUserScrolled] = useState(false);
  const [, setFocusTick] = useState(0);
  const focusedIndex = useRef<number>(undefined);
  const pendingFocus = useRef<{ index: number; target: RowFocus }>(undefined);
  const isAutoScrolling = useRef(false);
  const wasScrolling = useRef(false);
  const insets = useRef({ top: 0, bottom: 0 });

  const keepFocused = useCallback(
    (range: Range) => withIndex(defaultRangeExtractor(range), focusedIndex.current),
    [],
  );

  const virtualizer = useVirtualizer({
    count,
    enabled: viewport !== undefined,
    getScrollElement: () => viewport ?? null,
    initialOffset: () => viewport?.scrollTop ?? 0,
    initialRect: viewportRect,
    estimateSize: () => EPISODE_ROW_HEIGHT_PX,
    gap: ROW_GAP_PX,
    overscan: OVERSCAN_ROWS,
    scrollMargin: scrollMargin ?? 0,
    getItemKey: keyAt,
    rangeExtractor: keepFocused,
    isScrollingResetDelay: SCROLL_SETTLE_MS,
    useFlushSync: false,
  });
  const { isScrolling } = virtualizer;

  useEffect(() => {
    const hasStopped = wasScrolling.current && !isScrolling;
    wasScrolling.current = isScrolling;
    if (!hasStopped) return;
    if (isAutoScrolling.current) isAutoScrolling.current = false;
    else setHasUserScrolled(true);
  }, [isScrolling]);

  useLayoutEffect(() => {
    const list = listRef.current;
    const found = list ? viewportOf(list) : undefined;
    setViewportRect(found && { width: found.clientWidth, height: found.clientHeight });
    setViewport(found);
  }, [listRef]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !viewport) return;
    const measure = () => {
      insets.current = {
        top: headerRef.current?.offsetHeight ?? 0,
        bottom: pixelsOf(getComputedStyle(list).paddingBottom),
      };
      setScrollMargin(offsetWithin(list, viewport));
    };
    measure();
    const observer = new ResizeObserver(measure);
    Array.from(viewport.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [listRef, headerRef, viewport]);

  useEffect(() => {
    if (!viewport) return;
    const handOver = () => {
      isAutoScrolling.current = false;
    };
    const options = { capture: true, passive: true };
    USER_INPUT.forEach((type) => viewport.addEventListener(type, handOver, options));
    return () =>
      USER_INPUT.forEach((type) => viewport.removeEventListener(type, handOver, options));
  }, [viewport]);

  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const row = listRef.current?.querySelector(`[${INDEX_ATTRIBUTE}="${pending.index}"]`);
    if (!row) return;
    pendingFocus.current = undefined;
    const control =
      row.querySelector<HTMLElement>(FOCUS_SELECTORS[pending.target]) ??
      row.querySelector('button');
    control?.focus({ preventScroll: true });
  });

  const geometryOf = useCallback(
    (index: number): (RevealGeometry & { row: VirtualItem }) | undefined => {
      const scroller = virtualizer.scrollElement;
      const row = virtualizer.measurementsCache[index];
      if (!scroller || !row) return undefined;
      return {
        row,
        scrollTop: scroller.scrollTop,
        maxScrollTop: maxScrollTopOf(scroller),
        viewportHeight: scroller.clientHeight,
        headerHeight: insets.current.top,
        bottomInset: insets.current.bottom,
        rowTop: row.start - scroller.scrollTop,
        rowHeight: row.size,
      };
    },
    [virtualizer],
  );

  const reveal = useCallback(
    (index: number, options?: { focus: RowFocus }): boolean => {
      const scroller = virtualizer.scrollElement;
      const geometry = geometryOf(index);
      if (!scroller || !geometry) return false;
      const top = nextRevealTop(geometry);
      if (options?.focus) {
        focusedIndex.current = index;
        pendingFocus.current = { index, target: options.focus };
      }
      if (top === undefined) {
        setFocusTick((tick) => tick + 1);
        return true;
      }
      isAutoScrolling.current = true;
      glide(scroller, top);
      return true;
    },
    [virtualizer, geometryOf],
  );

  const landRow = useCallback(
    (index: number, { offset, focus }: LandingSpot) => {
      const scroller = virtualizer.scrollElement;
      const geometry = geometryOf(index);
      if (!scroller || !geometry) return;
      const { row, viewportHeight, maxScrollTop } = geometry;
      const top =
        offset === undefined
          ? centeredTop(row.start, row.size, viewportHeight, maxScrollTop)
          : pinnedTop(row.start, offset, maxScrollTop);
      if (focus) {
        focusedIndex.current = index;
        pendingFocus.current = { index, target: focus };
      }
      if (!hasTravel(scroller.scrollTop, top)) return;
      isAutoScrolling.current = true;
      scroller.scrollTop = top;
    },
    [virtualizer, geometryOf],
  );

  const offsetOnScreen = useCallback(
    (index: number): number | undefined => {
      const geometry = geometryOf(index);
      if (!geometry || rowPlacement(geometry) !== undefined) return undefined;
      return geometry.rowTop;
    },
    [geometryOf],
  );

  const placementOf = (index: number | undefined): RowPlacement | undefined => {
    const geometry = index === undefined ? undefined : geometryOf(index);
    return geometry ? rowPlacement(geometry) : undefined;
  };

  const trackFocus = useCallback((event: FocusEvent) => {
    focusedIndex.current = rowIndexOf(event.target);
  }, []);

  const forgetFocus = useCallback((event: FocusEvent) => {
    if (rowIndexOf(event.relatedTarget) === undefined) focusedIndex.current = undefined;
  }, []);

  return {
    isReady: viewport !== undefined && scrollMargin !== undefined,
    rows: virtualizer.getVirtualItems(),
    height: viewport ? virtualizer.getTotalSize() : estimatedHeight(count),
    scrollMargin: scrollMargin ?? 0,
    measureRow: virtualizer.measureElement,
    hasUserScrolled,
    isScrolling,
    placementOf,
    reveal,
    landRow,
    offsetOnScreen,
    trackFocus,
    forgetFocus,
  };
}
