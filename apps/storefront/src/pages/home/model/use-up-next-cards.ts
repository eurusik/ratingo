'use client';

import { useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { episodeCode } from '@/entities/episode';
import { useMarkEpisode, type EpisodeMark } from '@/features/mark-episode';
import { useShelveShow, type Shelf } from '@/features/shelve-show';
import type { UpNextItem } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';
import { cardStatesReducer, idOf, outcomeOf, shownCards, type ShownCard } from './up-next-cards';
import { markedToastFor } from './up-next-toast';
import { useRateShow } from './use-rate-show';

const LOCK_MS = 1200;

export interface UpNextCards {
  cards: ShownCard[];
  check: (item: UpNextItem, index: number) => void;
  shelve: (item: UpNextItem, index: number, shelf: Shelf) => void;
  rate: (item: UpNextItem, index: number, rating: number) => void;
  release: (mediaItemId: string) => void;
  finishCollapse: (mediaItemId: string) => void;
}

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
  const markEpisode = useMarkEpisode({ markedToast, onUndo, onRetry });

  const check = (item: UpNextItem, index: number) => {
    const mediaItemId = idOf(item);
    dispatch({ type: 'lock', item, index });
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
      if (card && card.state === undefined) check(card.item, index);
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
  const finishCollapse = useCallback(
    (mediaItemId: string) => dispatch({ type: 'collapsed', mediaItemId }),
    [],
  );

  return { cards, check, shelve, rate, release, finishCollapse };
}
