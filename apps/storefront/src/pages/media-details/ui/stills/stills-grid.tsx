'use client';

import { useId, type RefObject } from 'react';
import { Skeleton } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { SectionError } from '@/shared/ui';
import type { TitleStill } from '@/pages/media-details/model/stills/stills';
import { STILL_SIZES, StillThumb } from './still-thumb';

const MOST_PENDING_TILES = 24;

const GRID = 'grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3.5';

interface TilesProps {
  stills: readonly TitleStill[];
  isHidden?: boolean;
  onOpen: (path: string) => void;
}

function Tiles({ stills, isHidden, onOpen }: TilesProps) {
  return stills.map((still, index) => (
    <li key={still.path}>
      <StillThumb
        still={still}
        number={index + 1}
        sizes={STILL_SIZES.grid}
        isHidden={isHidden}
        onOpen={onOpen}
        className="w-full"
      />
    </li>
  ));
}

interface HiddenStillsProps {
  stills: readonly TitleStill[];
  onOpen: (path: string) => void;
}

function HiddenStills({ stills, onOpen }: HiddenStillsProps) {
  const { dict } = useTranslation();
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2.5">
      <h3 id={titleId} className="flex items-center gap-2 text-[15px] font-bold">
        {dict.fixStills.hidden}
        <span className="font-normal text-muted tabular-nums">{stills.length}</span>
      </h3>
      <ul className={GRID}>
        <Tiles stills={stills} isHidden onOpen={onOpen} />
      </ul>
    </section>
  );
}

export interface StillsGridProps {
  listRef: RefObject<HTMLDivElement | null>;
  stills: readonly TitleStill[];
  hiddenStills?: readonly TitleStill[];
  pendingCount: number;
  hasFailed: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onOpenStill: (path: string) => void;
  onOpenHidden?: (path: string) => void;
}

export function StillsGrid({
  listRef,
  stills,
  hiddenStills = [],
  pendingCount,
  hasFailed,
  isRetrying,
  onRetry,
  onOpenStill,
  onOpenHidden = onOpenStill,
}: StillsGridProps) {
  const { dict } = useTranslation();
  const pendingTiles = hasFailed ? 0 : Math.min(pendingCount, MOST_PENDING_TILES);
  const isEmpty = stills.length === 0 && pendingTiles === 0 && !hasFailed;

  return (
    <div ref={listRef} className="flex flex-col gap-4.5 pb-4">
      {isEmpty ? (
        <p className="text-[15px] leading-snug text-muted">
          {hiddenStills.length > 0 ? dict.fixStills.allHidden : dict.fixStills.empty}
        </p>
      ) : (
        <ul className={GRID}>
          <Tiles stills={stills} onOpen={onOpenStill} />
          {Array.from({ length: pendingTiles }, (_, index) => (
            <li key={index} aria-hidden>
              <Skeleton className="aspect-video w-full rounded-[14px] md:rounded-2xl" />
            </li>
          ))}
        </ul>
      )}
      {hasFailed ? (
        <SectionError
          title={dict.details.stills.loadFailed}
          onRetry={onRetry}
          isRetrying={isRetrying}
        />
      ) : null}
      {hiddenStills.length > 0 ? (
        <HiddenStills stills={hiddenStills} onOpen={onOpenHidden} />
      ) : null}
    </div>
  );
}
