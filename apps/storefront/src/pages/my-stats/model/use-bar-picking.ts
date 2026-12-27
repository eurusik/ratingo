'use client';

import { useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';

const DRAG_SLOP_PX = 8;
const EDGE_SWIPE_PX = 24;

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  isActive: boolean;
}

interface BarPicking {
  keys: readonly string[];
  picked: string | null;
  onPick: (key: string | null) => void;
}

const KEY_TARGET: Record<string, (index: number, last: number) => number> = {
  ArrowLeft: (index) => Math.max(0, index - 1),
  ArrowRight: (index, last) => Math.min(last, index + 1),
  Home: () => 0,
  End: (_index, last) => last,
};

function indexUnder(clientX: number, track: HTMLElement, count: number): number {
  const { left, width } = track.getBoundingClientRect();
  const index = Math.floor(((clientX - left) / width) * count);
  return Math.min(count - 1, Math.max(0, index));
}

export function useBarPicking({ keys, picked, onPick }: BarPicking) {
  const drag = useRef<Drag | null>(null);
  const hasJustDragged = useRef(false);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    hasJustDragged.current = false;
    const isPrimary = event.isPrimary && event.button === 0;
    const isEdgeSwipe = event.pointerType === 'touch' && event.clientX < EDGE_SWIPE_PX;
    drag.current =
      isPrimary && !isEdgeSwipe
        ? {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            isActive: false,
          }
        : null;
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!current.isActive) {
      const across = Math.abs(event.clientX - current.startX);
      const along = Math.abs(event.clientY - current.startY);
      if (across < DRAG_SLOP_PX || across <= along) return;
      current.isActive = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const key = keys[indexUnder(event.clientX, event.currentTarget, keys.length)];
    if (key !== undefined && key !== picked) onPick(key);
  };

  const onPointerEnd = () => {
    hasJustDragged.current = drag.current?.isActive ?? false;
    drag.current = null;
  };

  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    if (!hasJustDragged.current) return;
    hasJustDragged.current = false;
    event.stopPropagation();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && picked !== null) {
      onPick(null);
      return;
    }
    const bars = [...event.currentTarget.querySelectorAll('button')];
    const focused = bars.findIndex((bar) => bar === document.activeElement);
    const target = KEY_TARGET[event.key]?.(focused, bars.length - 1);
    if (focused === -1 || target === undefined) return;
    event.preventDefault();
    bars[target]?.focus();
    onPick(keys[target] ?? null);
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    onClickCapture,
    onKeyDown,
  };
}
