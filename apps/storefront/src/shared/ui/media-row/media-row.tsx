'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Button, Meter } from '@heroui/react';
import { Ellipsis } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { SwipeAction, SwipeableRow } from '../gestures';
import { MediaRowPoster } from './media-row-poster';
import { RowMenuDropdown } from './row-menu';
import type { RowMenu } from './row-menu-item';
import { RowSheet } from './row-sheet';

const HOVER_REVEAL =
  'transition-opacity motion-reduce:transition-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:group-focus-within/row:opacity-100 [@media(hover:hover)]:has-[[aria-expanded=true]]:opacity-100';

const ROW_TEXT = 'flex min-w-0 flex-1 items-center gap-3.5 text-foreground md:gap-4.5';

const KEYBOARD_ONLY = 'not-focus-visible:sr-only md:hidden';

type RowStatusTone = 'new' | 'default';

export function RowStatus({
  tone = 'default',
  children,
}: {
  tone?: RowStatusTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'text-[13px] font-semibold md:text-sm',
        tone === 'new' ? 'text-accent' : 'text-foreground/80',
      )}
    >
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

interface MediaRowProps {
  href?: string;
  onOpen?: () => void;
  title: string;
  identity: string;
  imageUrl?: string;
  status?: ReactNode;
  progress?: RowProgress;
  action?: ReactNode;
  menu?: RowMenu;
  isEager?: boolean;
}

function RowBody({
  href,
  onOpen,
  title,
  identity,
  imageUrl,
  status,
  progress,
  action,
  isEager,
  moreButton,
}: Omit<MediaRowProps, 'menu'> & { moreButton?: ReactNode }) {
  const content = (
    <>
      <MediaRowPoster imageUrl={imageUrl} isEager={isEager} />
      <span className="flex min-w-0 flex-1 flex-col gap-[5px] md:gap-1.5">
        <span className="line-clamp-3 text-base leading-tight font-bold md:line-clamp-2 md:text-[17px]">
          {title}
        </span>
        <span className="text-[13px] text-muted tabular-nums md:text-sm">{identity}</span>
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
    </>
  );

  return (
    <div className="group/row flex items-center gap-3 py-1.5 md:gap-3.5 md:py-2">
      {href ? (
        <Link
          href={href}
          onClick={onOpen}
          className={cn(
            ROW_TEXT,
            'rounded-xl no-underline outline-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          )}
        >
          {content}
        </Link>
      ) : (
        <div className={ROW_TEXT}>{content}</div>
      )}
      {action}
      {moreButton}
    </div>
  );
}

export function MediaRow({ menu, ...row }: MediaRowProps) {
  const { dict } = useTranslation();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [hasOpenedSheet, setHasOpenedSheet] = useState(false);

  if (!menu) return <RowBody {...row} />;

  const openSheet = () => {
    setHasOpenedSheet(true);
    setIsSheetOpen(true);
  };
  const moreButton = (
    <>
      <span className={cn('flex max-md:hidden', HOVER_REVEAL)}>
        <RowMenuDropdown
          label={menu.label}
          items={menu.destructive ? [...menu.items, menu.destructive] : menu.items}
        />
      </span>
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
        onLongPress={openSheet}
        actions={
          <div className="flex h-full md:hidden">
            <SwipeAction icon={Ellipsis} label={dict.common.more} onPress={openSheet} />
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
        <RowBody {...row} moreButton={moreButton} />
      </SwipeableRow>
      {hasOpenedSheet ? (
        <RowSheet
          isOpen={isSheetOpen}
          onOpenChange={setIsSheetOpen}
          title={row.title}
          identity={row.identity}
          imageUrl={row.imageUrl}
          items={menu.items}
          destructive={menu.destructive}
        />
      ) : null}
    </>
  );
}
