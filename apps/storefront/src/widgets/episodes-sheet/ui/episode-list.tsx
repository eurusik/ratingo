'use client';

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { episodeKey, type Episode, type ListPlacement, type Season } from '@/entities/episode';
import { interpolate, useTranslation } from '@/shared/i18n';
import { episodeIndexIn, type RowPlacement } from '../model/reveal-next';
import { useEpisodeList, type LandingSpot, type RowFocus } from '../model/use-episode-list';

export interface EpisodeListHandle {
  reveal: (index: number, options?: { focus: RowFocus }) => boolean;
  offsetOnScreen: (index: number) => number | undefined;
}

export interface Landing extends LandingSpot {
  episode: Episode;
}

interface EpisodeListProps {
  ref: Ref<EpisodeListHandle>;
  season: Season;
  headerRef: RefObject<HTMLElement | null>;
  landOn?: Landing;
  onLanded: () => void;
  nextIndex?: number;
  onNextPlacement: (placement: RowPlacement | undefined) => void;
  renderRow: (episode: Episode, placement: ListPlacement) => ReactNode;
}

export function EpisodeList({
  ref,
  season,
  headerRef,
  landOn,
  onLanded,
  nextIndex,
  onNextPlacement,
  renderRow,
}: EpisodeListProps) {
  const { dict } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);
  const { episodes } = season;
  const keyAt = useCallback((index: number) => episodeKey(episodes[index]), [episodes]);
  const list = useEpisodeList({ listRef, headerRef, count: episodes.length, keyAt });
  const { isReady, landRow, reveal, offsetOnScreen } = list;
  useImperativeHandle(ref, () => ({ reveal, offsetOnScreen }), [reveal, offsetOnScreen]);

  useLayoutEffect(() => {
    const index = episodeIndexIn(season, landOn?.episode);
    if (!isReady || !landOn || index === undefined) return;
    landRow(index, landOn);
    onLanded();
  }, [isReady, season, landOn, landRow, onLanded]);

  const placement = list.hasUserScrolled ? list.placementOf(nextIndex) : undefined;
  const isStillMoving = list.isScrolling && placement !== undefined;
  useEffect(() => {
    if (!isStillMoving) onNextPlacement(placement);
  }, [isStillMoving, placement, onNextPlacement]);
  useEffect(() => () => onNextPlacement(undefined), [onNextPlacement]);

  return (
    <ul
      ref={listRef}
      aria-label={interpolate(dict.episodes.season, { number: season.number })}
      onFocus={list.trackFocus}
      onBlur={list.forgetFocus}
      style={{ height: list.height }}
      className="relative box-content pb-[calc(6rem+var(--safe-bottom))] [&>li]:scroll-mt-40 [&>li]:scroll-mb-28"
    >
      {list.rows.map((row) =>
        renderRow(episodes[row.index], {
          listIndex: row.index,
          listSize: episodes.length,
          listOffset: row.start - list.scrollMargin,
          listItemRef: list.measureRow,
        }),
      )}
    </ul>
  );
}
