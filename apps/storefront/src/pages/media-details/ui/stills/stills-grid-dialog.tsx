'use client';

import type { RefObject } from 'react';
import { Skeleton } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { ResponsiveDialog, SectionError } from '@/shared/ui';
import type { TitleStill } from '@/pages/media-details/model/stills/stills';
import { STILL_SIZES, StillThumb } from './still-thumb';

const MOST_PENDING_TILES = 24;

interface StillsGridDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  listRef: RefObject<HTMLUListElement | null>;
  stills: readonly TitleStill[];
  pendingCount: number;
  hasFailed: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onOpenStill: (path: string) => void;
}

export function StillsGridDialog({
  isOpen,
  onOpenChange,
  listRef,
  stills,
  pendingCount,
  hasFailed,
  isRetrying,
  onRetry,
  onOpenStill,
}: StillsGridDialogProps) {
  const { dict } = useTranslation();
  const pendingTiles = hasFailed ? 0 : Math.min(pendingCount, MOST_PENDING_TILES);

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      backSteps={1}
      title={dict.details.stills.title}
      size="full"
      isWide
    >
      <div className="flex flex-col gap-4.5 pb-4">
        <ul ref={listRef} className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3.5">
          {stills.map((still, index) => (
            <li key={still.path}>
              <StillThumb
                still={still}
                number={index + 1}
                sizes={STILL_SIZES.grid}
                onOpen={onOpenStill}
                className="w-full"
              />
            </li>
          ))}
          {Array.from({ length: pendingTiles }, (_, index) => (
            <li key={index} aria-hidden>
              <Skeleton className="aspect-video w-full rounded-[14px] md:rounded-2xl" />
            </li>
          ))}
        </ul>
        {hasFailed ? (
          <SectionError
            title={dict.details.stills.loadFailed}
            onRetry={onRetry}
            isRetrying={isRetrying}
          />
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
