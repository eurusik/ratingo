'use client';

import { useState } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { useUndoToast, type FixPlace } from '@/entities/fix';
import type { ModeratedStills } from '@/shared/api';
import {
  useSwitchStill,
  type StillSwitchRequest,
} from '@/pages/media-details/model/fix-stills/use-switch-still';
import { StillViewer, type StillViewerProps } from '../stills/still-viewer';
import { useOpenedStill } from '../stills/viewer-context';
import { StillAsBackdrop } from './still-as-backdrop';
import { StillMenu } from './still-menu';

interface OpenedStillMenuProps {
  moderated: ModeratedStills;
  onOpen: (path: string) => void;
  onUseAsBackdrop: () => void;
  onSwitch: (request: StillSwitchRequest) => void;
}

function OpenedStillMenu({ moderated, onOpen, onUseAsBackdrop, onSwitch }: OpenedStillMenuProps) {
  const {
    still: { path, episode },
    takeAway,
  } = useOpenedStill();
  const shown = moderated.shown.find((still) => still.path === path);
  const moderatedStill = shown ?? moderated.hidden.find((still) => still.path === path);
  if (!moderatedStill) return null;

  const { headSeq } = moderatedStill;
  return (
    <StillMenu
      isHidden={!shown}
      onOpen={() => onOpen(path)}
      onUseAsBackdrop={episode ? undefined : onUseAsBackdrop}
      onSwitch={() => takeAway(() => onSwitch({ path, headSeq, action: shown ? 'hide' : 'show' }))}
    />
  );
}

interface BackdropTry {
  id: number;
  path: string;
  isOpen: boolean;
}

export interface ModeratedStillViewerProps extends Omit<StillViewerProps, 'menu'> {
  mediaItemId: string;
  moderated: ModeratedStills | undefined;
}

export function ModeratedStillViewer({
  mediaItemId,
  moderated,
  ...viewer
}: ModeratedStillViewerProps) {
  const { canModerate } = useAuth();
  const [place] = useState<FixPlace>({ mediaItemId });
  const offerUndo = useUndoToast(place);
  const switchStill = useSwitchStill(mediaItemId, offerUndo);
  const [backdrop, setBackdrop] = useState<BackdropTry>();
  const setBackdropOpen = (isOpen: boolean) =>
    setBackdrop((current) => current && { ...current, isOpen });

  return (
    <>
      <StillViewer
        {...viewer}
        menu={
          canModerate && moderated ? (
            <OpenedStillMenu
              moderated={moderated}
              onOpen={(path) =>
                setBackdrop((current) => ({ id: (current?.id ?? 0) + 1, path, isOpen: false }))
              }
              onUseAsBackdrop={() => setBackdropOpen(true)}
              onSwitch={switchStill}
            />
          ) : null
        }
      />
      {backdrop ? (
        <StillAsBackdrop
          key={backdrop.id}
          place={place}
          path={backdrop.path}
          isOpen={backdrop.isOpen}
          offerUndo={offerUndo}
          onClose={() => setBackdropOpen(false)}
        />
      ) : null}
    </>
  );
}
