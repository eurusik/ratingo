'use client';

import { memo, type Ref } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import { originalTitleLang } from '@/shared/lib';
import { ForeignText, ROW_STILL_HEIGHT_PX } from '@/shared/ui';
import { episodeCode, episodeKey, episodeShortCode } from '../model/episode-code';
import { episodeMeta, episodeOriginalTitle, episodeTitle } from '../model/episode-format';
import type { Episode } from '../model/season';
import { NextBadge, TvMazeRating } from './episode-badges';
import { DescribeChip, MarkZone, OpenZone, PickToggle } from './episode-row-controls';
import { EpisodeStill } from './episode-still';

interface EpisodeRowProps extends Partial<ListPlacement> {
  episode: Episode;
  isAired: boolean;
  isNext?: boolean;
  isWatched?: boolean;
  isPicked?: boolean;
  isOpened?: boolean;
  onWatchedChange?: (episode: Episode, watched: boolean) => void;
  onPick?: (episode: Episode) => void;
  onOpen?: (episode: Episode) => void;
  onOpenIntent?: (episode: Episode) => void;
  onMenu?: (episode: Episode, anchor: Element) => void;
}

export interface ListPlacement {
  listIndex: number;
  listSize: number;
  listOffset: number;
  listItemRef: Ref<HTMLLIElement>;
}

type EpisodeState = Required<Pick<EpisodeRowProps, 'episode' | 'isAired' | 'isNext' | 'isWatched'>>;

const ROW_PADDING_Y_PX = 8;

export const EPISODE_ROW_HEIGHT_PX = ROW_STILL_HEIGHT_PX + 2 * ROW_PADDING_Y_PX;

const ROW = 'flex items-center gap-3 rounded-2xl px-2 py-2 text-start';

function EpisodeText({ episode, isAired, isNext, isWatched }: EpisodeState) {
  const { dict, locale } = useTranslation();
  const meta = episodeMeta(episode, isAired, dict, locale);
  const originalTitle = episodeOriginalTitle(episode, locale);

  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className={cn('truncate text-[15px] leading-5 font-bold', isWatched && 'text-muted')}
          >
            {episodeTitle(episode, dict)}
          </span>
          {isNext ? <NextBadge /> : null}
        </span>
        {originalTitle ? (
          <ForeignText
            lang={originalTitleLang(episode.originalTitleLanguage)}
            className="truncate text-[13px] leading-4 text-muted"
          >
            {originalTitle}
          </ForeignText>
        ) : null}
      </span>
      <span className="flex h-5 min-w-0 items-center gap-1.5 text-[13px] text-muted tabular-nums">
        {meta ? <span className="truncate">{meta}</span> : null}
        {isAired && episode.rating !== undefined ? <TvMazeRating rating={episode.rating} /> : null}
      </span>
    </span>
  );
}

type RowMode = 'pick' | 'mark' | 'open' | 'static';

function rowMode(
  props: Pick<EpisodeRowProps, 'isAired' | 'onPick' | 'onWatchedChange' | 'onOpen'>,
): RowMode {
  if (props.onPick) return 'pick';
  if (props.onWatchedChange && props.isAired) return 'mark';
  if (props.onOpen) return 'open';
  return 'static';
}

export const EpisodeRow = memo(function EpisodeRow(props: EpisodeRowProps) {
  const {
    episode,
    isAired,
    isNext = false,
    isWatched = false,
    isPicked = false,
    isOpened = false,
    onWatchedChange,
    onPick,
    onOpen,
    onOpenIntent,
    onMenu,
    listIndex,
    listSize,
    listOffset,
    listItemRef,
  } = props;
  const isPlaced = listOffset !== undefined;
  const { dict } = useTranslation();
  const labelValues = { code: episodeCode(episode, dict), title: episodeTitle(episode, dict) };
  const mode = rowMode(props);
  const isDimmed = !isAired || (mode === 'pick' && isWatched);
  const content = (
    <>
      <span
        className={cn('relative flex shrink-0 rounded-[10px]', isOpened && 'ring-2 ring-accent')}
      >
        <EpisodeStill
          episode={episode}
          badge={episodeShortCode(episode, dict)}
          size="row"
          isDimmed={isWatched}
        />
      </span>
      <EpisodeText episode={episode} isAired={isAired} isNext={isNext} isWatched={isWatched} />
    </>
  );

  return (
    <li
      ref={listItemRef}
      data-episode-key={episodeKey(episode)}
      data-index={listIndex}
      aria-setsize={listSize}
      aria-posinset={listIndex === undefined ? undefined : listIndex + 1}
      style={isPlaced ? { transform: `translateY(${listOffset}px)` } : undefined}
      className={cn(
        '-mx-2 flex rounded-2xl',
        isPlaced ? 'absolute inset-x-0 top-0' : 'relative',
        isDimmed && 'opacity-60',
        (isPicked || isOpened) && 'bg-accent-soft',
      )}
    >
      {onOpen && (mode === 'mark' || mode === 'open') ? (
        <OpenZone
          label={interpolate(dict.episodes.detail.open, labelValues)}
          className={cn(ROW, 'min-w-0 flex-1', mode === 'mark' && 'pe-1')}
          onOpen={() => onOpen(episode)}
          onIntent={onOpenIntent ? () => onOpenIntent(episode) : undefined}
          onMenu={mode === 'mark' && onMenu ? (anchor) => onMenu(episode, anchor) : undefined}
        >
          {content}
          {mode === 'open' ? <DescribeChip /> : null}
        </OpenZone>
      ) : (
        <div className={cn(ROW, 'min-w-0 flex-1', mode === 'pick' && 'pe-16')}>{content}</div>
      )}
      {mode === 'mark' && onWatchedChange ? (
        <MarkZone
          label={interpolate(dict.episodes.detail.watchedToggle, labelValues)}
          isWatched={isWatched}
          onWatchedChange={(watched) => onWatchedChange(episode, watched)}
        />
      ) : null}
      {mode === 'pick' && onPick ? (
        <PickToggle
          label={interpolate(dict.episodes.episodeAria, labelValues)}
          isMarked={isPicked || isWatched}
          isDisabled={!isAired || isWatched}
          onPick={() => onPick(episode)}
        />
      ) : null}
    </li>
  );
});
