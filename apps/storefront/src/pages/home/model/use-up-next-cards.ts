'use client';

import { useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { episodeCode } from '@/entities/episode';
import { useMarkEpisode, type EpisodeMark } from '@/features/mark-episode';
import { useRewatchShow } from '@/features/save-to-library';
import { useShelveShow, type Shelf } from '@/features/shelve-show';
import type { UpNextItem } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';
import {
  cardStatesReducer,
  idOf,
  outcomeOf,
  shownCards,
  type CardAction,
  type ShownCard,
} from './up-next-cards';
import { REVEAL_MS } from './up-next-card-motion';
import { markedToastFor } from './up-next-toast';
import { useRateShow } from './use-rate-show';

const LOCK_MS = 1200;

export interface UpNextCards {
  cards: ShownCard[];
  check: (item: UpNextItem, index: number) => void;
  shelve: (item: UpNextItem, index: number, shelf: Shelf) => void;
  stopRewatch: (item: UpNextItem, index: number) => void;
  rate: (item: UpNextItem, index: number, rating: number) => void;
  release: (mediaItemId: string) => void;
  settle: (action: SettleAction) => void;
}

export type SettleAction = Extract<
  CardAction,
  { type: 'collapsed' } | { type: 'failShown' } | { type: 'returned' }
>;

function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

export function useUpNextCards(served: readonly UpNextItem[]): UpNextCards {
  const { dict, locale } = useTranslation();
  const [states, dispatch] = useReducer(cardStatesReducer, {});
  const cards = useMemo(() => shownCards(served, states), [served, states]);
  const latestServed = useLatest(served);
  const rateShow = useRateShow();
  const shelveShow = useShelveShow();
  const rewatchShow = useRewatchShow();

  const restore = useCallback(
    (mediaItemId: string) => dispatch({ type: 'restore', mediaItemId }),
    [],
  );

  const markedToast = useCallback(
    (mark: EpisodeMark) => {
      const item = latestServed.current.find((each) => idOf(each) === mark.show.mediaItemId);
      return item ? markedToastFor(item, dict, locale) : undefined;
    },
    [dict, latestServed, locale],
  );
  const onUndo = useCallback(
    (mark: EpisodeMark) => {
      track('up_next_undo', {});
      restore(mark.show.mediaItemId);
    },
    [restore],
  );
  const retryThroughCard = useRef<(mark: EpisodeMark) => void>(() => undefined);
  const onRetry = useCallback((mark: EpisodeMark) => retryThroughCard.current(mark), []);
  const onMarkFailed = useCallback(
    (mark: EpisodeMark) => dispatch({ type: 'fail', mediaItemId: mark.show.mediaItemId }),
    [],
  );
  const markEpisode = useMarkEpisode({ markedToast, onUndo, onRetry, onMarkFailed });

  const check = (item: UpNextItem, index: number) => {
    const mediaItemId = idOf(item);
    dispatch({ type: 'lock', item, index });
    setTimeout(() => dispatch({ type: 'revealTime', mediaItemId }), REVEAL_MS);
    setTimeout(() => dispatch({ type: 'lockTimeUp', mediaItemId }), LOCK_MS);
    track('up_next_mark', {
      is_new: item.isNew,
      remaining: item.remainingAired,
      outcome: outcomeOf(item),
    });
    markEpisode({
      show: { mediaItemId, title: item.mediaSummary.title },
      episodeId: item.episode.id,
      code: episodeCode({ seasonNumber: item.episode.season, number: item.episode.episode }, dict),
    });
  };

  useLayoutEffect(() => {
    retryThroughCard.current = (mark) => {
      const index = cards.findIndex(({ item }) => item.episode.id === mark.episodeId);
      const card = cards[index];
      const canRetry = card && (card.state === undefined || card.state.phase === 'failed');
      if (canRetry) check(card.item, index);
    };
  });

  const shelve = (item: UpNextItem, index: number, shelf: Shelf) => {
    const { id, title, type } = item.mediaSummary;
    dispatch({ type: 'collapse', item, index });
    shelveShow({ mediaItemId: id, title, type }, shelf, {
      onUndo: () => restore(id),
      onFailed: () => restore(id),
    });
  };

  const stopRewatch = (item: UpNextItem, index: number) => {
    if (!item.rewatch) return;
    const { id, title } = item.mediaSummary;
    dispatch({ type: 'collapse', item, index });
    rewatchShow.stop({ mediaItemId: id, title }, item.rewatch, {
      onUndo: () => restore(id),
      onFailed: () => restore(id),
    });
  };

  const rate = (item: UpNextItem, index: number, rating: number) => {
    const { id, title } = item.mediaSummary;
    void rateShow({ mediaItemId: id, title }, rating).then((isSaved) => {
      if (isSaved) dispatch({ type: 'collapse', item, index, outcome: 'seasonDoneRate' });
    });
  };

  const release = useCallback(
    (mediaItemId: string) =>
      dispatch({ type: 'release', mediaItemId, served: latestServed.current }),
    [latestServed],
  );
  const settle = useCallback((action: SettleAction) => dispatch(action), []);

  return { cards, check, shelve, stopRewatch, rate, release, settle };
}
