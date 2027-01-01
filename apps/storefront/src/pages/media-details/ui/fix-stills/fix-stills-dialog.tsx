'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { FixDialog, LostAccessNotice, type FixPlace } from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import { useModeratedStills } from '@/pages/media-details/model/fix-stills/use-moderated-stills';
import { findStillFrame } from '../stills/still-frames';
import { STILL_SIZES } from '../stills/still-thumb';
import { StillsGrid } from '../stills/stills-grid';
import { ModeratedStillViewer } from './moderated-still-viewer';

const TILES_WHILE_LOADING = 12;

interface OpenedStill {
  path: string;
  isHidden: boolean;
}

export interface FixStillsDialogProps {
  place: FixPlace;
  title: string;
  isOpen: boolean;
  onSheetSettledOpen?: () => void;
  onBack: () => void;
  onClose: () => void;
}

export function FixStillsDialog({
  place: { mediaItemId },
  title,
  isOpen,
  onSheetSettledOpen,
  onBack,
  onClose,
}: FixStillsDialogProps) {
  const { dict } = useTranslation();
  const { isAuthenticated, canModerate } = useAuth();
  const hasLostAccess = isAuthenticated && !canModerate;
  const list = useModeratedStills(mediaItemId, isOpen && canModerate);
  const { shown, hidden } = list.data ?? { shown: [], hidden: [] };
  const gridRef = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<OpenedStill>();
  const openedStills = opened?.isHidden ? hidden : shown;
  const findFrame = useCallback((path: string) => findStillFrame(gridRef.current, path), []);
  useLayoutEffect(() => () => setOpened(undefined), []);

  return (
    <>
      <FixDialog
        title={dict.details.stills.title}
        isOpen={isOpen}
        isWide
        isBusy={false}
        hasUnsaved={false}
        leaveCopy={dict.fixPicture.leave}
        onSheetSettledOpen={onSheetSettledOpen}
        onBack={onBack}
        onClose={onClose}
      >
        {hasLostAccess ? <LostAccessNotice text={dict.fixStills.lostAccess} /> : null}
        {hasLostAccess && !list.data ? null : (
          <StillsGrid
            listRef={gridRef}
            stills={shown}
            hiddenStills={hidden}
            pendingCount={list.data ? 0 : TILES_WHILE_LOADING}
            hasFailed={list.isError && !list.data}
            isRetrying={list.isFetching}
            onRetry={() => void list.refetch()}
            onOpenStill={(path) => setOpened({ path, isHidden: false })}
            onOpenHidden={(path) => setOpened({ path, isHidden: true })}
          />
        )}
      </FixDialog>
      {opened && openedStills.length > 0 ? (
        <ModeratedStillViewer
          key={opened.path}
          mediaItemId={mediaItemId}
          moderated={list.data}
          stills={openedStills}
          total={openedStills.length}
          title={title}
          startPath={opened.path}
          previewSizes={STILL_SIZES.grid}
          findFrame={findFrame}
          onClose={() => setOpened(undefined)}
        />
      ) : null}
    </>
  );
}
