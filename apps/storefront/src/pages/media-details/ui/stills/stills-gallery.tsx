'use client';

import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@ratingo/web-core/auth';
import { useCloseOnHide } from '@/shared/lib';
import type { TitleStills } from '@/pages/media-details/model/stills/stills';
import {
  useGalleryStills,
  type StillsOwner,
} from '@/pages/media-details/model/stills/use-gallery-stills';
import type { ModeratedStillViewerProps } from '../fix-stills/moderated-still-viewer';
import { findStillFrame } from './still-frames';
import { railSizesOf, STILL_SIZES } from './still-thumb';

const loadViewer = () => import('./still-viewer').then((module) => module.StillViewer);
const loadModeratedViewer = () =>
  import('../fix-stills/moderated-still-viewer').then((module) => module.ModeratedStillViewer);
const loadGrid = () => import('./stills-grid-dialog').then((module) => module.StillsGridDialog);

const StillViewer = dynamic(loadViewer, { ssr: false });
const ModeratedStillViewer = dynamic(loadModeratedViewer, { ssr: false });
const StillsGridDialog = dynamic(loadGrid, { ssr: false });

interface PreloadOptions {
  hasMore: boolean;
  canModerate: boolean;
}

export async function preloadGallery({ hasMore, canModerate }: PreloadOptions): Promise<void> {
  await Promise.all([
    canModerate ? loadModeratedViewer() : loadViewer(),
    hasMore ? loadGrid() : undefined,
  ]);
}

interface OpenedStill {
  path: string;
  from: 'rail' | 'grid';
  isHidden: boolean;
  isModerated: boolean;
}

export interface Gallery {
  opened: OpenedStill | null;
  isGridOpen: boolean;
  wasGridOpened: boolean;
  openStill: (still: Omit<OpenedStill, 'isModerated'>) => void;
  closeStill: () => void;
  openGrid: () => void;
  setGridOpen: (isOpen: boolean) => void;
}

export function useGallery(): Gallery {
  const { canModerate } = useAuth();
  const [opened, setOpened] = useState<OpenedStill | null>(null);
  const [isGridOpen, setIsGridOpen] = useState(false);
  const [wasGridOpened, setWasGridOpened] = useState(false);
  useCloseOnHide(setIsGridOpen);
  useLayoutEffect(() => () => setOpened(null), []);

  return {
    opened,
    isGridOpen,
    wasGridOpened,
    openStill: (still) => setOpened({ ...still, isModerated: canModerate }),
    closeStill: () => setOpened(null),
    openGrid: () => {
      setWasGridOpened(true);
      setIsGridOpen(true);
    },
    setGridOpen: setIsGridOpen,
  };
}

interface ViewerProps extends ModeratedStillViewerProps {
  isModerated: boolean;
}

function Viewer({ isModerated, mediaItemId, moderated, ...viewer }: ViewerProps) {
  return isModerated ? (
    <ModeratedStillViewer mediaItemId={mediaItemId} moderated={moderated} {...viewer} />
  ) : (
    <StillViewer {...viewer} />
  );
}

interface StillsGalleryProps {
  gallery: Gallery;
  owner: StillsOwner;
  title: string;
  preview: TitleStills;
  railRef: RefObject<HTMLElement | null>;
}

export function StillsGallery({ gallery, owner, title, preview, railRef }: StillsGalleryProps) {
  const { opened, isGridOpen, wasGridOpened, openStill, closeStill, setGridOpen } = gallery;
  const gridRef = useRef<HTMLDivElement>(null);
  const { moderated, stills, total, hasFailed, isRetrying, retry } = useGalleryStills(
    owner,
    preview,
    isGridOpen || opened !== null,
  );
  const openedFrom = opened?.from;
  const findFrame = useCallback(
    (path: string) =>
      findStillFrame(openedFrom === 'grid' ? gridRef.current : railRef.current, path),
    [openedFrom, railRef],
  );
  const openedStills = opened?.isHidden ? (moderated?.hidden ?? []) : stills;
  return (
    <>
      {wasGridOpened ? (
        <StillsGridDialog
          isOpen={isGridOpen}
          onOpenChange={setGridOpen}
          listRef={gridRef}
          stills={stills}
          hiddenStills={moderated?.hidden}
          pendingCount={total - stills.length}
          hasFailed={hasFailed}
          isRetrying={isRetrying}
          onRetry={retry}
          onOpenStill={(path) => openStill({ path, from: 'grid', isHidden: false })}
          onOpenHidden={(path) => openStill({ path, from: 'grid', isHidden: true })}
        />
      ) : null}
      {opened && openedStills.length > 0 ? (
        <Viewer
          key={opened.path}
          isModerated={opened.isModerated}
          mediaItemId={owner.mediaItemId}
          moderated={moderated}
          stills={openedStills}
          total={opened.isHidden ? openedStills.length : total}
          title={title}
          startPath={opened.path}
          previewSizes={opened.from === 'grid' ? STILL_SIZES.grid : railSizesOf(preview)}
          findFrame={findFrame}
          onClose={closeStill}
        />
      ) : null}
    </>
  );
}
