'use client';

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { episodeKey, type Episode, type Season } from '@/entities/episode';
import { interpolate, useTranslation } from '@/shared/i18n';
import { episodeIndexIn, type RowPlacement } from '../model/reveal-next';
import { useEpisodeList } from '../model/use-episode-list';

export interface RowSlot {
  listIndex: number;
  listSize: number;
  listOffset: number;
  listItemRef: Ref<HTMLLIElement>;
}

export interface EpisodeListHandle {
  reveal: (index: number, options?: { focus: boolean }) => void;
}

interface EpisodeListProps {
  ref: Ref<EpisodeListHandle>;
  season: Season;
  headerRef: RefObject<HTMLElement | null>;
  landOn?: Episode;
  onLanded: () => void;
  nextIndex?: number;
  onNextPlacement: (placement: RowPlacement | undefined) => void;
  renderRow: (episode: Episode, slot: RowSlot) => ReactNode;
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
  const { isReady, focusRow, reveal } = list;
  useImperativeHandle(ref, () => ({ reveal }), [reveal]);

  const landIndex = episodeIndexIn(season, landOn);
  useEffect(() => {
    if (!isReady || landIndex === undefined) return;
    focusRow(landIndex);
    onLanded();
  }, [isReady, landIndex, focusRow, onLanded]);

  const nextPlacement =
    list.hasUserScrolled && !list.isScrolling ? list.placementOf(nextIndex) : undefined;
  useEffect(() => {
    onNextPlacement(nextPlacement);
  }, [nextPlacement, onNextPlacement]);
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
