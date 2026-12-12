'use client';

import { useRef, type MouseEvent, type ReactNode } from 'react';
import { mergeProps, useButton, useLongPress } from 'react-aria';
import { ToggleButton } from '@heroui/react';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { useScrollSafePress } from '@/shared/lib';

const PRESSABLE_ZONE =
  'cursor-pointer rounded-2xl transition-colors delay-0 select-none [-webkit-touch-callout:none] hover:bg-default/40 data-[pressed=true]:bg-default/55 data-[pressed=true]:delay-90';

function CheckMark({
  isOn,
  previewsOnHover = false,
}: {
  isOn: boolean;
  previewsOnHover?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200',
        isOn ? 'border-accent bg-accent text-accent-foreground' : 'border-muted/40',
        !isOn && previewsOnHover && 'group-hover/mark:border-accent',
      )}
    >
      {isOn ? <Check className="size-5" strokeWidth={2.8} /> : null}
      {!isOn && previewsOnHover ? (
        <Check
          className="size-5 text-accent opacity-0 transition-opacity group-hover/mark:opacity-60"
          strokeWidth={2.8}
        />
      ) : null}
    </span>
  );
}

const PICK_OVERLAY =
  'absolute inset-0 h-auto w-auto justify-end rounded-2xl px-0 pe-2 transform-none active:transform-none data-[pressed=true]:transform-none [--toggle-button-bg-hover:transparent] [--toggle-button-bg-pressed:transparent] [--toggle-button-bg-selected-hover:transparent] [--toggle-button-bg-selected-pressed:transparent] [--toggle-button-bg-selected:transparent] [--toggle-button-fg-selected:currentColor] [&_svg]:size-5';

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
      <CheckMark isOn={isMarked} />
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

export function MarkZone({ label, isWatched, onWatchedChange }: MarkZoneProps) {
  const { ref, buttonProps } = useZoneButton(label, () => onWatchedChange(!isWatched));

  return (
    <button
      {...buttonProps}
      ref={ref}
      aria-pressed={isWatched}
      className={cn(PRESSABLE_ZONE, 'group/mark flex w-15 shrink-0 items-center justify-center')}
    >
      <CheckMark isOn={isWatched} previewsOnHover />
    </button>
  );
}
