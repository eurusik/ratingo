'use client';

import { useCallback, useRef, useState } from 'react';
import type { Episode } from '@/entities/episode';
import { jumpDirection, type JumpDirection, type RowPlacement } from './reveal-next';

interface NextEpisodeJumpOptions {
  shownSeason: number;
  next?: Episode;
  nextIndex?: number;
  isPicking: boolean;
  revealInList: (index: number) => void;
  selectSeason: (seasonNumber: number) => void;
  onLanded: () => void;
}

export interface NextEpisodeJump {
  direction?: JumpDirection;
  landOn?: Episode;
  jump: () => void;
  landed: () => void;
  setPlacement: (placement: RowPlacement | undefined) => void;
  takeLanding: () => boolean;
}

export function useNextEpisodeJump({
  shownSeason,
  next,
  nextIndex,
  isPicking,
  revealInList,
  selectSeason,
  onLanded,
}: NextEpisodeJumpOptions): NextEpisodeJump {
  const [placement, setPlacement] = useState<RowPlacement>();
  const [landOn, setLandOn] = useState<Episode>();
  const isLanding = useRef(false);

  const landed = useCallback(() => {
    setLandOn(undefined);
    onLanded();
  }, [onLanded]);

  const takeLanding = useCallback(() => {
    const wasLanding = isLanding.current;
    isLanding.current = false;
    return wasLanding;
  }, []);

  const jump = () => {
    if (!next) return;
    if (nextIndex !== undefined) {
      revealInList(nextIndex);
      return;
    }
    isLanding.current = true;
    setLandOn(next);
    selectSeason(next.seasonNumber);
  };

  return {
    direction: isPicking ? undefined : jumpDirection(next, shownSeason, placement),
    landOn,
    jump,
    landed,
    setPlacement,
    takeLanding,
  };
}
