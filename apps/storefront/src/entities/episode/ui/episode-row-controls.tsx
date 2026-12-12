'use client';

import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { mergeProps, useButton, useLongPress } from 'react-aria';
import { ToggleButton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { useScrollSafePress } from '@/shared/lib';
import { CheckGlyph, type CheckMotion } from '@/shared/ui';

const PRESSABLE_ZONE =
  'cursor-pointer rounded-2xl transition-colors delay-0 select-none [-webkit-touch-callout:none] hover:bg-default/40 data-[pressed=true]:bg-default/55 data-[pressed=true]:delay-90';

const PICK_OVERLAY =
  'absolute inset-0 h-auto w-auto justify-end rounded-2xl px-0 pe-2 transform-none active:transform-none data-[pressed=true]:transform-none [--toggle-button-bg-hover:transparent] [--toggle-button-bg-pressed:transparent] [--toggle-button-bg-selected-hover:transparent] [--toggle-button-bg-selected-pressed:transparent] [--toggle-button-bg-selected:transparent] [--toggle-button-fg-selected:currentColor]';

interface PickToggleProps {
  label: string;
  isMarked: boolean;
  isDisabled: boolean;
  onPick: () => void;
}

export function PickToggle({ label, isMarked, isDisabled, onPick }: PickToggleProps) {
  const pressHandlers = useScrollSafePress(onPick);

  return (
    <ToggleButton
      variant="ghost"
      aria-label={label}
      isSelected={isMarked}
      isDisabled={isDisabled}
      {...pressHandlers}
      className={PICK_OVERLAY}
    >
      <CheckGlyph isOn={isMarked} tone="accent" />
    </ToggleButton>
  );
}

function useZoneButton(label: string, onPress: () => void) {
  const ref = useRef<HTMLButtonElement>(null);
  const pressHandlers = useScrollSafePress(onPress);
  const { buttonProps, isPressed } = useButton({ ...pressHandlers, 'aria-label': label }, ref);
  return { ref, buttonProps: { ...buttonProps, 'data-pressed': isPressed || undefined } };
}

function isTouchContextMenu(event: MouseEvent<HTMLButtonElement>): boolean {
  const { nativeEvent } = event;
  return 'pointerType' in nativeEvent && nativeEvent.pointerType === 'touch';
}

interface OpenZoneProps {
  label: string;
  className?: string;
  children: ReactNode;
  onOpen: () => void;
  onIntent?: () => void;
  onMenu?: (anchor: Element) => void;
}

export function OpenZone({ label, className, children, onOpen, onIntent, onMenu }: OpenZoneProps) {
  const { dict } = useTranslation();
  const { ref, buttonProps } = useZoneButton(label, onOpen);
  const { longPressProps } = useLongPress({
    isDisabled: onMenu === undefined,
    pointerType: 'touch',
    accessibilityDescription: dict.episodes.detail.menuHint,
    onLongPress: (event) => onMenu?.(event.target),
  });
  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    if (!onMenu) return;
    event.preventDefault();
    if (isTouchContextMenu(event)) return;
    onMenu(event.currentTarget);
  };

  return (
    <button
      {...mergeProps(buttonProps, longPressProps, {
        onPointerEnter: onIntent,
        onFocus: onIntent,
        onContextMenu: openMenu,
      })}
      ref={ref}
      className={cn(PRESSABLE_ZONE, className)}
    >
      {children}
    </button>
  );
}

export function DescribeChip() {
  const { dict } = useTranslation();

  return (
    <span
      aria-hidden
      className="ms-auto inline-flex h-8 shrink-0 items-center gap-0.5 ps-2.5 pe-1 text-[13px] font-semibold text-muted"
    >
      {dict.episodes.detail.describe}
      <ChevronRight className="size-4" />
    </span>
  );
}

interface MarkZoneProps {
  label: string;
  isWatched: boolean;
  onWatchedChange: (watched: boolean) => void;
}

const HOVER_RING =
  'opacity-50 transition-[stroke-dashoffset] duration-360 ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none pointer-fine:group-hover/mark:[stroke-dashoffset:0]';

const HOVER_TICK =
  'stroke-accent opacity-0 transition-opacity duration-200 pointer-fine:group-hover/mark:opacity-70';

const SQUEEZE =
  'flex transition-transform delay-0 duration-180 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-data-[pressed=true]/mark:scale-88 group-data-[pressed=true]/mark:delay-90 motion-reduce:transition-none motion-reduce:group-data-[pressed=true]/mark:scale-100';

export function MarkZone({ label, isWatched, onWatchedChange }: MarkZoneProps) {
  const [tapped, setTapped] = useState<{ motion: CheckMotion; isWatched: boolean }>();
  const motion = tapped?.isWatched === isWatched ? tapped.motion : undefined;
  const [seenWatched, setSeenWatched] = useState(isWatched);
  if (seenWatched !== isWatched) {
    setSeenWatched(isWatched);
    if (tapped && tapped.isWatched !== isWatched) setTapped(undefined);
  }
  const { ref, buttonProps } = useZoneButton(label, () => {
    setTapped({ motion: isWatched ? 'undraw' : 'draw', isWatched: !isWatched });
    onWatchedChange(!isWatched);
  });

  return (
    <button
      {...buttonProps}
      ref={ref}
      aria-pressed={isWatched}
      className={cn(PRESSABLE_ZONE, 'group/mark flex w-15 shrink-0 items-center justify-center')}
    >
      <span className={SQUEEZE}>
        <CheckGlyph
          isOn={isWatched}
          tone="accent"
          motion={motion}
          previewRingClassName={HOVER_RING}
          idleTickClassName={HOVER_TICK}
          onMotionEnd={() => setTapped(undefined)}
        />
      </span>
    </button>
  );
}
