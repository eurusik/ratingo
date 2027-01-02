'use client';

import { useState, type ReactNode } from 'react';
import { Button, Meter } from '@heroui/react';
import { Ellipsis } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { SHARED_ART_SOURCE, useCloseOnHide } from '@/shared/lib';
import { ForwardLink } from '../forward-link/forward-link';
import { SwipeAction, SwipeableRow } from '../gestures';
import { FAN_HOST } from '../mini-poster-fan/fan-host';
import { MediaRowPoster } from './media-row-poster';
import { RowMenuDropdown } from './row-menu';
import type { RowMenu } from './row-menu-item';
import { RowSheet } from './row-sheet';

export const ROW_FRAME = 'flex items-center gap-3 py-1.5 md:gap-3.5 md:py-2';

export const ROW_HOVER =
  'md:-mx-3 md:rounded-2xl md:px-3 md:transition-colors md:hover:bg-foreground/10 motion-reduce:transition-none';

const ROW_TEXT = 'flex min-w-0 flex-1 items-center text-foreground';

type RowArtGap = 'default' | 'wide';

const ART_GAP: Record<RowArtGap, string> = {
  default: 'gap-3.5 md:gap-4.5',
  wide: cn('gap-5.5', FAN_HOST),
};

const KEYBOARD_ONLY = 'not-focus-visible:sr-only md:hidden';

type RowStatusTone = 'new' | 'done' | 'default';

const STATUS_TONE_CLASS: Record<RowStatusTone, string> = {
  new: 'text-accent',
  done: 'text-success',
  default: 'text-foreground/80',
};

export function RowStatus({
  tone = 'default',
  children,
}: {
  tone?: RowStatusTone;
  children: ReactNode;
}) {
  return (
    <span className={cn('text-[13px] font-semibold md:text-sm', STATUS_TONE_CLASS[tone])}>
      {children}
    </span>
  );
}

type RowEventTone = 'accent' | 'warning' | 'inverse';

const EVENT_TONE_CLASS: Record<RowEventTone, string> = {
  accent: 'bg-accent text-accent-foreground',
  warning: 'bg-warning text-warning-foreground',
  inverse: 'bg-foreground text-background',
};

export function RowEvent({ tone, children }: { tone: RowEventTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-5.5 items-center self-start rounded-[7px] px-2 text-[11px] font-extrabold tracking-[0.3px] uppercase',
        EVENT_TONE_CLASS[tone],
      )}
    >
      {children}
    </span>
  );
}

interface RowProgress {
  value: number;
  max: number;
  label: string;
}

interface RowContent {
  href?: string;
  rel?: string;
  prefetch?: boolean;
  onOpen?: () => void | Promise<void>;
  title: ReactNode;
  identity: ReactNode;
  note?: ReactNode;
  imageUrl?: string;
  art?: ReactNode;
  trailingArt?: ReactNode;
  status?: ReactNode;
  progress?: RowProgress;
  action?: ReactNode;
  isEager?: boolean;
  artGap?: RowArtGap;
}

interface MenuRowProps extends RowContent {
  title: string;
  identity: string;
  menu: RowMenu;
}

type MediaRowProps = (RowContent & { menu?: undefined }) | MenuRowProps;

function RowBody({
  href,
  rel,
  prefetch,
  onOpen,
  title,
  identity,
  note,
  imageUrl,
  art,
  trailingArt,
  status,
  progress,
  action,
  isEager,
  artGap = 'default',
  moreButton,
}: RowContent & { moreButton?: ReactNode }) {
  const content = (
    <>
      {art ?? (
        <MediaRowPoster
          imageUrl={imageUrl}
          isEager={isEager}
          artMarker={href ? SHARED_ART_SOURCE : undefined}
        />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-[5px] md:gap-1.5">
        <span className="line-clamp-3 text-base leading-tight font-bold md:line-clamp-2 md:text-[17px]">
          {title}
        </span>
        {identity == null ? null : (
          <span className="text-[13px] text-muted tabular-nums md:text-sm">{identity}</span>
        )}
        {note == null ? null : (
          <span className="truncate text-[13px] text-muted md:text-sm">{note}</span>
        )}
        {status}
        {progress ? (
          <Meter
            aria-label={progress.label}
            value={progress.value}
            maxValue={Math.max(progress.max, 1)}
            size="sm"
            className="mt-0.5 max-w-45 md:max-w-50"
          >
            <Meter.Track>
              <Meter.Fill />
            </Meter.Track>
          </Meter>
        ) : null}
      </span>
      {trailingArt}
    </>
  );

  return (
    <div className={cn(ROW_FRAME, href && ROW_HOVER)}>
      {href ? (
        <ForwardLink
          href={href}
          arrivingTitle={typeof title === 'string' ? title : undefined}
          rel={rel}
          prefetch={prefetch}
          onClick={onOpen}
          className={cn(
            ROW_TEXT,
            ART_GAP[artGap],
            'rounded-xl no-underline outline-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus',
          )}
        >
          {content}
        </ForwardLink>
      ) : (
        <div className={cn(ROW_TEXT, ART_GAP[artGap])}>{content}</div>
      )}
      {action}
      {moreButton}
    </div>
  );
}

interface RowWithMenuProps {
  menu: RowMenu;
  title: string;
  identity: string;
  imageUrl?: string;
  children: (moreButton: ReactNode) => ReactNode;
}

export function RowWithMenu({ menu, title, identity, imageUrl, children }: RowWithMenuProps) {
  const { dict } = useTranslation();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  useCloseOnHide(setIsSheetOpen);
  const [menuInSheet, setMenuInSheet] = useState<RowMenu | null>(null);

  const isEmpty = menu.items.length === 0 && !menu.destructive;
  const hasMoreThanSwipe = menu.items.some((item) => !menu.swipe?.includes(item));

  const openSheet = () => {
    setMenuInSheet(menu);
    setIsSheetOpen(true);
  };
  const moreButton = isEmpty ? null : (
    <>
      {menu.isPhoneOnly ? null : (
        <span className="flex max-md:hidden">
          <RowMenuDropdown
            label={menu.label}
            items={menu.destructive ? [...menu.items, menu.destructive] : menu.items}
          />
        </span>
      )}
      <Button
        isIconOnly
        variant="ghost"
        aria-label={menu.label}
        onPress={openSheet}
        className={cn('size-11 shrink-0 rounded-full text-muted', KEYBOARD_ONLY)}
      >
        <Ellipsis aria-hidden className="size-5" />
      </Button>
    </>
  );

  return (
    <>
      <SwipeableRow
        onLongPress={isEmpty ? undefined : openSheet}
        actions={
          <div className="flex h-full md:hidden">
            {hasMoreThanSwipe ? (
              <SwipeAction icon={Ellipsis} label={dict.common.more} onPress={openSheet} />
            ) : null}
            {menu.swipe?.map((item) => (
              <SwipeAction
                key={item.id}
                icon={item.icon}
                label={item.swipeLabel ?? item.label}
                tone={item.isDanger || item.id === menu.destructive?.id ? 'danger' : 'neutral'}
                onPress={() => item.onAction?.()}
              />
            ))}
          </div>
        }
      >
        {children(moreButton)}
      </SwipeableRow>
      {menuInSheet ? (
        <RowSheet
          isOpen={isSheetOpen}
          onOpenChange={setIsSheetOpen}
          title={title}
          identity={identity}
          imageUrl={imageUrl}
          items={isEmpty ? menuInSheet.items : menu.items}
          destructive={isEmpty ? menuInSheet.destructive : menu.destructive}
        />
      ) : null}
    </>
  );
}

function MenuRow({ menu, ...row }: MenuRowProps) {
  return (
    <RowWithMenu menu={menu} title={row.title} identity={row.identity} imageUrl={row.imageUrl}>
      {(moreButton) => <RowBody {...row} moreButton={moreButton} />}
    </RowWithMenu>
  );
}

export function MediaRow(props: MediaRowProps) {
  return props.menu ? <MenuRow {...props} /> : <RowBody {...props} />;
}
