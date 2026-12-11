'use client';

import { useEffect, useState } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { episodeCode } from '@/entities/episode';
import { useIsMarkingEpisode } from '@/features/mark-episode';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { prefersReducedMotion } from '@/shared/lib';
import { MediaCard, RailItem, RowCheckButton, RowStatus, type RowMenu } from '@/shared/ui';
import type { ShownCard } from '../model/up-next-cards';
import { cardStatus } from '../model/up-next-status';
import { UP_NEXT_CARD_WIDTH } from './up-next-skeleton';
import { UpNextRate } from './up-next-rate';

const COLLAPSE_MS = 280;

const NO_EPISODE = '';

interface UpNextCardProps {
  card: ShownCard;
  now: number;
  menu: RowMenu;
  isEager: boolean;
  onCheck: () => void;
  onRelease: (mediaItemId: string) => void;
  onCollapsed: (mediaItemId: string) => void;
  onRate: (rating: number) => void;
  onOpen: () => void;
}

function useLockRelease({ item, state }: ShownCard, onRelease: (mediaItemId: string) => void) {
  const lockedEpisodeId = state?.phase === 'locked' ? state.item.episode.id : NO_EPISODE;
  const isMarking = useIsMarkingEpisode(lockedEpisodeId);
  const canRelease = state?.phase === 'locked' && state.isTimeUp && !isMarking;
  const mediaItemId = item.mediaSummary.id;

  useEffect(() => {
    if (canRelease) onRelease(mediaItemId);
  }, [canRelease, mediaItemId, onRelease]);
}

function useCollapse({ item, state }: ShownCard, onCollapsed: (mediaItemId: string) => void) {
  const isLeaving = state?.phase === 'leaving';
  const mediaItemId = item.mediaSummary.id;

  useEffect(() => {
    if (!isLeaving) return;
    const timer = setTimeout(
      () => onCollapsed(mediaItemId),
      prefersReducedMotion() ? 0 : COLLAPSE_MS,
    );
    return () => clearTimeout(timer);
  }, [isLeaving, mediaItemId, onCollapsed]);
}

export function UpNextCard({
  card,
  now,
  menu,
  isEager,
  onCheck,
  onRelease,
  onCollapsed,
  onRate,
  onOpen,
}: UpNextCardProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.home.upNext;
  const { item, state } = card;
  const show = item.mediaSummary;
  const [firstEpisodeId] = useState(item.episode.id);
  useLockRelease(card, onRelease);
  useCollapse(card, onCollapsed);

  const code = episodeCode(
    { seasonNumber: item.episode.season, number: item.episode.episode },
    dict,
  );
  const status = cardStatus(card, now, dict, locale);
  const isMarked = state?.phase === 'locked' || (state?.phase === 'leaving' && state.outcome);
  const action =
    state?.phase === 'rating' ? (
      <UpNextRate label={interpolate(copy.rate, { title: show.title })} onRate={onRate} />
    ) : (
      <RowCheckButton
        label={interpolate(isMarked ? copy.marked : copy.mark, { title: show.title, code })}
        isChecked={Boolean(isMarked)}
        checkedTone="success"
        isDisabled={state !== undefined}
        onCheck={onCheck}
      />
    );

  return (
    <RailItem
      className={cn(
        UP_NEXT_CARD_WIDTH,
        state?.phase === 'leaving' && 'overflow-hidden motion-safe:animate-rail-item-out',
      )}
    >
      <MediaCard
        href={mediaRoute(show.type, show.slug)}
        onOpen={onOpen}
        title={show.title}
        identity={code}
        imageUrl={show.poster?.medium}
        isEager={isEager}
        menu={menu}
        action={action}
        details={
          <span
            key={item.episode.id}
            className={cn(
              'flex flex-col gap-1',
              item.episode.id !== firstEpisodeId && 'motion-safe:animate-episode-in',
            )}
          >
            <span className="text-[13px] text-muted tabular-nums">{code}</span>
            <RowStatus tone={status.tone}>{status.text}</RowStatus>
          </span>
        }
      />
    </RailItem>
  );
}
