'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { episodeCode } from '@/entities/episode';
import { useIsMarkingEpisode } from '@/features/mark-episode';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  MediaCard,
  RailItem,
  RollingDigits,
  RollingLine,
  RowStatus,
  type RollDirection,
  type RowMenu,
} from '@/shared/ui';
import type { ShownCard } from '../model/up-next-cards';
import { cardStatus } from '../model/up-next-status';
import type { SettleAction } from '../model/use-up-next-cards';
import { UpNextCheck, type CheckLook } from './up-next-check';
import { UP_NEXT_CARD_WIDTH } from './up-next-skeleton';
import { UpNextRate } from './up-next-rate';

const COLLAPSE_MS = 520;
const SHAKE_MS = 400;
const REOPEN_MS = 520;
const DONE_STATUS_DELAY_MS = 620;
const NO_EPISODE = '';
const EPISODES_PER_SEASON_ORDER = 100_000;

const WASH =
  'pointer-events-none absolute end-[30px] top-1/2 size-[560px] translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--success)_30%,transparent)_0,color-mix(in_srgb,var(--success)_12%,transparent)_38%,transparent_70%)] motion-safe:animate-card-wash motion-reduce:hidden';

const SLOT_MOTION = {
  leaving:
    'overflow-hidden motion-safe:animate-rail-card-out motion-reduce:animate-rail-card-fade-out',
  returning:
    'overflow-hidden motion-safe:animate-rail-card-in motion-reduce:animate-rail-card-fade-in',
  entering: 'motion-safe:animate-rail-card-enter motion-reduce:animate-fade-in',
};

interface UpNextCardProps {
  card: ShownCard;
  now: number;
  menu: RowMenu;
  isEager: boolean;
  enterDelayMs?: number;
  onCheck: () => void;
  onRelease: (mediaItemId: string) => void;
  onSettle: (action: SettleAction) => void;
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

function settleOf({ state, isReturning }: ShownCard): {
  type: SettleAction['type'];
  afterMs: number;
} | null {
  if (state?.phase === 'leaving') return { type: 'collapsed', afterMs: COLLAPSE_MS };
  if (state?.phase === 'failed') return { type: 'failShown', afterMs: SHAKE_MS };
  if (isReturning) return { type: 'returned', afterMs: REOPEN_MS };
  return null;
}

function useMotionSettle(card: ShownCard, onSettle: (action: SettleAction) => void) {
  const pending = settleOf(card);
  const type = pending?.type;
  const afterMs = pending?.afterMs;
  const mediaItemId = card.item.mediaSummary.id;

  useEffect(() => {
    if (!type) return;
    const timer = setTimeout(() => onSettle({ type, mediaItemId }), afterMs);
    return () => clearTimeout(timer);
  }, [type, afterMs, mediaItemId, onSettle]);
}

function useRollDirection(order: number, isDone: boolean): RollDirection {
  const [last, setLast] = useState({ order, isDone, direction: 'up' as RollDirection });
  if (last.order === order && last.isDone === isDone) return last.direction;
  const isBack = order < last.order || (order === last.order && last.isDone && !isDone);
  const direction: RollDirection = isBack ? 'down' : 'up';
  setLast({ order, isDone, direction });
  return direction;
}

function checkLookOf({ state }: ShownCard): CheckLook {
  if (state?.phase === 'failed') return 'failed';
  if (state?.phase === 'locked') return 'marked';
  if (state?.phase === 'leaving' && state.outcome) return 'marked';
  return 'idle';
}

function slotMotionOf({ state, isReturning }: ShownCard, enterDelayMs: number | undefined) {
  if (state?.phase === 'leaving') return SLOT_MOTION.leaving;
  if (isReturning) return SLOT_MOTION.returning;
  if (enterDelayMs !== undefined) return SLOT_MOTION.entering;
  return undefined;
}

export function UpNextCard({
  card,
  now,
  menu,
  isEager,
  enterDelayMs,
  onCheck,
  onRelease,
  onSettle,
  onRate,
  onOpen,
}: UpNextCardProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.home.upNext;
  const { item, state } = card;
  const show = item.mediaSummary;
  useLockRelease(card, onRelease);
  useMotionSettle(card, onSettle);

  const code = episodeCode(
    { seasonNumber: item.episode.season, number: item.episode.episode },
    dict,
  );
  const status = cardStatus(card, now, dict, locale);
  const isDone = status.tone === 'done';
  const direction = useRollDirection(
    item.episode.season * EPISODES_PER_SEASON_ORDER + item.episode.episode,
    isDone,
  );
  const look = checkLookOf(card);
  const outcome = state && 'outcome' in state ? state.outcome : undefined;
  const isCaughtUp = look === 'marked' && outcome === 'caughtUp';
  const slotMotion = slotMotionOf(card, enterDelayMs);
  const slotStyle: CSSProperties | undefined =
    slotMotion === SLOT_MOTION.entering ? { animationDelay: `${enterDelayMs}ms` } : undefined;

  const action =
    state?.phase === 'rating' ? (
      <UpNextRate label={interpolate(copy.rate, { title: show.title })} onRate={onRate} />
    ) : (
      <UpNextCheck
        look={look}
        isPopping={isCaughtUp}
        label={interpolate(look === 'marked' ? copy.marked : copy.mark, {
          title: show.title,
          code,
        })}
        isDisabled={state !== undefined}
        onCheck={onCheck}
      />
    );

  return (
    <RailItem className={cn(UP_NEXT_CARD_WIDTH, slotMotion)} style={slotStyle}>
      <MediaCard
        href={mediaRoute(show.type, show.slug)}
        onOpen={onOpen}
        title={show.title}
        identity={code}
        imageUrl={show.poster?.medium}
        isEager={isEager}
        menu={menu}
        action={action}
        className={cn(state?.phase === 'failed' && 'motion-safe:animate-card-shake')}
        overlay={
          isCaughtUp ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
            >
              <span className={WASH} />
            </span>
          ) : null
        }
        details={
          <>
            <RollingDigits
              text={code}
              direction={direction}
              className="text-[13px] text-muted tabular-nums"
            />
            <RollingLine
              id={`${item.episode.id}:${status.text}`}
              direction={direction}
              delayMs={state?.phase === 'locked' ? DONE_STATUS_DELAY_MS : 0}
            >
              <RowStatus tone={status.tone}>{status.text}</RowStatus>
            </RollingLine>
          </>
        }
      />
    </RailItem>
  );
}
