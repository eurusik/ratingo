'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { SHARED_ART_SOURCE, useCloseOnHide } from '@/shared/lib';
import { ForwardLink } from '../forward-link/forward-link';
import { attachLongPress } from '../gestures/long-press';
import { MediaRowPoster } from './media-row-poster';
import { RowMenuDropdown } from './row-menu';
import type { RowMenu } from './row-menu-item';
import { RowSheet } from './row-sheet';

export const MEDIA_CARD_FRAME =
  'h-31 rounded-xl bg-surface p-2 ring-1 ring-foreground/8 md:h-33 md:p-2.5';

export const MEDIA_CARD_POSTER = 'h-27 w-18 rounded-lg md:h-28 md:w-19';

export const MEDIA_CARD_GAP = 'gap-3 md:gap-3.5';

const PRESS_SCALE =
  'transition-transform duration-220 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-pressing:scale-[0.965] data-pressing:duration-500 data-pressing:ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none motion-reduce:data-pressing:scale-100';

interface MediaCardProps {
  href: string;
  onOpen?: () => void;
  title: string;
  identity: string;
  imageUrl?: string;
  details: ReactNode;
  action?: ReactNode;
  overlay?: ReactNode;
  menu: RowMenu;
  isEager?: boolean;
  className?: string;
}

function useLongPress(onLongPress: () => void) {
  const targetRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onLongPress);
  const [isPressing, setIsPressing] = useState(false);

  useEffect(() => {
    callbackRef.current = onLongPress;
  });

  useEffect(() => {
    const target = targetRef.current;
    if (!target) return;
    return attachLongPress(target, () => callbackRef.current(), {
      onPressChange: setIsPressing,
    });
  }, []);

  return { targetRef, isPressing };
}

export function MediaCard({
  href,
  onOpen,
  title,
  identity,
  imageUrl,
  details,
  action,
  overlay,
  menu,
  isEager,
  className,
}: MediaCardProps) {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  useCloseOnHide(setIsSheetOpen);
  const [hasOpenedSheet, setHasOpenedSheet] = useState(false);
  const openSheet = () => {
    setHasOpenedSheet(true);
    setIsSheetOpen(true);
  };
  const { targetRef: cardRef, isPressing } = useLongPress(openSheet);
  const menuItems = menu.destructive ? [...menu.items, menu.destructive] : menu.items;

  return (
    <>
      <div
        ref={cardRef}
        data-pressing={isPressing || undefined}
        className={cn(
          'group relative flex items-center [-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none',
          PRESS_SCALE,
          MEDIA_CARD_FRAME,
          MEDIA_CARD_GAP,
          className,
        )}
      >
        {overlay}
        <ForwardLink
          href={href}
          arrivingTitle={title}
          onClick={onOpen}
          className={cn(
            'flex min-w-0 flex-1 items-center self-stretch rounded-lg text-foreground no-underline transition-opacity outline-none hover:opacity-85 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus',
            MEDIA_CARD_GAP,
          )}
        >
          <MediaRowPoster
            imageUrl={imageUrl}
            isEager={isEager}
            className={MEDIA_CARD_POSTER}
            artMarker={SHARED_ART_SOURCE}
          />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="line-clamp-2 text-[15px] leading-tight font-bold break-words">
              {title}
            </span>
            {details}
          </span>
        </ForwardLink>
        {action}
        <span className="absolute end-1 top-1 opacity-0 transition-opacity group-hover:opacity-100 group-has-focus-visible:opacity-100 motion-reduce:transition-none pointer-coarse:pointer-events-none">
          <RowMenuDropdown label={menu.label} items={menuItems} triggerClassName="size-9" />
        </span>
      </div>
      {hasOpenedSheet ? (
        <RowSheet
          isOpen={isSheetOpen}
          onOpenChange={setIsSheetOpen}
          title={title}
          identity={identity}
          imageUrl={imageUrl}
          items={menu.items}
          destructive={menu.destructive}
        />
      ) : null}
    </>
  );
}
