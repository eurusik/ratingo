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
  type VirtualItem,
} from '@tanstack/react-virtual';
import { motionScrollBehavior } from '@/shared/lib';
import { pixelsOf, viewportOf } from '../lib/scroll-container';
import {
  centeredTop,
  farJumpStart,
  nextRevealTop,
  rowPlacement,
  type RevealGeometry,
  type RowPlacement,
} from './reveal-next';

const ROW_HEIGHT_PX = 79;
const ROW_GAP_PX = 6;
const OVERSCAN_ROWS = 10;
const SCROLL_SETTLE_MS = 250;
const MIN_TRAVEL_PX = 1;
const INDEX_ATTRIBUTE = 'data-index';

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
  return Math.max(0, count * (ROW_HEIGHT_PX + ROW_GAP_PX) - ROW_GAP_PX);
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

function willMove(scroller: HTMLElement, top: number): boolean {
  return Math.abs(top - scroller.scrollTop) >= MIN_TRAVEL_PX;
}

export function useEpisodeList({ listRef, headerRef, count, keyAt }: EpisodeListOptions) {
  const [viewport, setViewport] = useState<HTMLElement>();
  const [scrollMargin, setScrollMargin] = useState<number>();
  const [hasUserScrolled, setHasUserScrolled] = useState(false);
  const focusedIndex = useRef<number>(undefined);
  const pendingFocus = useRef<number>(undefined);
  const isAutoScrolling = useRef(false);
  const wasScrolling = useRef(false);

  const keepFocused = useCallback(
    (range: Range) => withIndex(defaultRangeExtractor(range), focusedIndex.current),
    [],
  );

  const virtualizer = useVirtualizer({
    count,
    enabled: viewport !== undefined,
    getScrollElement: () => viewport ?? null,
    initialOffset: () => viewport?.scrollTop ?? 0,
    estimateSize: () => ROW_HEIGHT_PX,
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
    setViewport(list ? viewportOf(list) : undefined);
  }, [listRef]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !viewport) return;
    const measure = () => setScrollMargin(offsetWithin(list, viewport));
    measure();
    const observer = new ResizeObserver(measure);
    Array.from(viewport.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [listRef, viewport]);

  useLayoutEffect(() => {
    const index = pendingFocus.current;
    if (index === undefined) return;
    const row = listRef.current?.querySelector(`[${INDEX_ATTRIBUTE}="${index}"]`);
    if (!row) return;
    pendingFocus.current = undefined;
    row.querySelector('button')?.focus({ preventScroll: true });
  });

  const geometryOf = useCallback(
    (index: number): (RevealGeometry & { row: VirtualItem }) | undefined => {
      const scroller = virtualizer.scrollElement;
      const row = virtualizer.measurementsCache[index];
      const list = listRef.current;
      if (!scroller || !row || !list) return undefined;
      return {
        row,
        scrollTop: scroller.scrollTop,
        maxScrollTop: maxScrollTopOf(scroller),
        viewportHeight: scroller.clientHeight,
        headerHeight: headerRef.current?.offsetHeight ?? 0,
        bottomInset: pixelsOf(getComputedStyle(list).paddingBottom),
        rowTop: row.start - scroller.scrollTop,
        rowHeight: row.size,
      };
    },
    [virtualizer, listRef, headerRef],
  );

  const reveal = useCallback(
    (index: number, options?: { focus: boolean }) => {
      const scroller = virtualizer.scrollElement;
      const geometry = geometryOf(index);
      if (!scroller || !geometry) return;
      if (options?.focus) pendingFocus.current = index;
      const top = nextRevealTop(geometry);
      if (top === undefined) return;
      isAutoScrolling.current = true;
      glide(scroller, top);
    },
    [virtualizer, geometryOf],
  );

  const focusRow = useCallback(
    (index: number) => {
      const scroller = virtualizer.scrollElement;
      const geometry = geometryOf(index);
      if (!scroller || !geometry) return;
      const { row, viewportHeight, maxScrollTop } = geometry;
      const top = centeredTop(row.start, row.size, viewportHeight, maxScrollTop);
      focusedIndex.current = index;
      pendingFocus.current = index;
      if (!willMove(scroller, top)) return;
      isAutoScrolling.current = true;
      scroller.scrollTop = top;
    },
    [virtualizer, geometryOf],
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
    focusRow,
    trackFocus,
    forgetFocus,
  };
}
