'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import type { LucideIcon } from 'lucide-react';
import { attachLongPress } from './long-press';
import { playSwipeHintWhenSeen, rememberSwipeLearned } from './swipe-hint';
import { attachSwipeReveal } from './swipe-reveal';

const TOUCH_AREA_TO_SCREEN_EDGES = 'max-md:-mx-4';
const CONTENT_BACK_INSIDE_PAGE_GUTTER = 'max-md:px-4';

interface SwipeableRowProps {
  actions: ReactNode;
  children: ReactNode;
  className?: string;
  onLongPress?: () => void;
}

export function SwipeableRow({ actions, children, className, onLongPress }: SwipeableRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const longPressRef = useRef(onLongPress);
  const hasLongPress = onLongPress !== undefined;

  useEffect(() => {
    longPressRef.current = onLongPress;
  });

  useEffect(() => {
    const row = rowRef.current;
    const content = contentRef.current;
    const actions = actionsRef.current;
    if (!row || !content || !actions) return;
    const reveal = attachSwipeReveal({
      row,
      content,
      actions,
      onOpenedBySwipe: rememberSwipeLearned,
    });
    const stopHint = playSwipeHintWhenSeen(row, reveal);
    return () => {
      stopHint();
      reveal.detach();
    };
  }, []);

  useEffect(() => {
    const content = contentRef.current;
    if (!content || !hasLongPress) return;
    return attachLongPress(content, () => longPressRef.current?.());
  }, [hasLongPress]);

  return (
    <div
      ref={rowRef}
      className={`group relative overflow-hidden md:overflow-visible ${TOUCH_AREA_TO_SCREEN_EDGES} ${className ?? ''}`}
    >
      <div
        ref={actionsRef}
        className="invisible absolute inset-y-0 right-0 flex [transition:visibility_0s_linear_0.4s] group-data-[dragging]:visible group-data-[dragging]:[transition:none] group-data-[open]:visible group-data-[open]:[transition:none] group-data-[peeking]:visible group-data-[peeking]:[transition:none]"
      >
        {actions}
      </div>
      <div
        ref={contentRef}
        className={`relative touch-pan-y ${CONTENT_BACK_INSIDE_PAGE_GUTTER} bg-(--swipeable-row-surface,var(--background)) [-webkit-touch-callout:none] group-data-[dragging]:select-none [@media(pointer:coarse)]:select-none`}
      >
        {children}
      </div>
    </div>
  );
}

type SwipeActionTone = 'neutral' | 'danger';

interface SwipeActionProps {
  icon: LucideIcon;
  label: string;
  tone?: SwipeActionTone;
  onPress: () => void;
}

export function SwipeAction({ icon: Icon, label, tone = 'neutral', onPress }: SwipeActionProps) {
  return (
    <Button
      excludeFromTabOrder
      variant={tone === 'danger' ? 'danger' : 'tertiary'}
      onPress={onPress}
      className="h-full min-h-tap w-20 flex-col gap-1.5 rounded-none px-1 text-xs font-semibold"
    >
      <Icon aria-hidden className="size-5" />
      {label}
    </Button>
  );
}
