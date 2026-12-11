'use client';

import { Button } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { ForwardLink } from '../forward-link/forward-link';
import { Sheet, SheetAction } from '../sheet';
import { MediaRowPoster, SHEET_POSTER } from './media-row-poster';
import type { RowMenuItem } from './row-menu-item';

const ROW_CLASS =
  'flex min-h-13 w-full items-center gap-3.5 text-base text-foreground no-underline focus-visible:outline-2 focus-visible:outline-focus';

function SheetRow({ item, onClose }: { item: RowMenuItem; onClose: () => void }) {
  const Icon = item.icon;
  const icon = (
    <Icon
      aria-hidden
      className={cn('m-0 size-5 shrink-0', item.isDanger ? 'text-danger' : 'text-muted')}
    />
  );

  if (item.href) {
    return (
      <ForwardLink href={item.href} onClick={onClose} className={ROW_CLASS}>
        {icon}
        <span className="flex-1">{item.label}</span>
        <ChevronRight aria-hidden className="size-[18px] text-muted" />
      </ForwardLink>
    );
  }
  return (
    <Button
      variant="ghost"
      fullWidth
      onPress={() => {
        onClose();
        item.onAction?.();
      }}
      className={cn(
        ROW_CLASS,
        'h-auto justify-start rounded-none px-0 font-normal',
        item.isDanger && 'text-danger',
      )}
    >
      {icon}
      <span className="flex-1 text-start">{item.label}</span>
    </Button>
  );
}

interface RowSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  identity: string;
  imageUrl?: string;
  items: readonly RowMenuItem[];
  destructive?: RowMenuItem;
}

export function RowSheet({
  isOpen,
  onOpenChange,
  title,
  identity,
  imageUrl,
  items,
  destructive,
}: RowSheetProps) {
  const close = () => onOpenChange(false);
  const DestructiveIcon = destructive?.icon;

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={title}
      description={identity}
      leading={<MediaRowPoster imageUrl={imageUrl} className={SHEET_POSTER} />}
      footer={
        destructive && DestructiveIcon ? (
          <SheetAction
            variant="danger-soft"
            onPress={() => {
              close();
              destructive.onAction?.();
            }}
          >
            <DestructiveIcon aria-hidden className="size-[18px]" />
            {destructive.label}
          </SheetAction>
        ) : undefined
      }
    >
      <ul
        className={cn(
          'flex flex-col divide-y divide-separator',
          !destructive && 'pb-(--safe-bottom)',
        )}
      >
        {items.map((item) => (
          <li key={item.id}>
            <SheetRow item={item} onClose={close} />
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
