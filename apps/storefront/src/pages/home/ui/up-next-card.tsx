'use client';

import { useEffect, type CSSProperties } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { episodeCode } from '@/entities/episode';
import { useIsMarkingEpisode } from '@/features/mark-episode';
import type { UpNextItem } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  MediaCard,
  RailItem,
  RollingDigits,
  RollingLine,
  RowStatus,
  type RowMenu,
} from '@/shared/ui';
import type { ShownCard } from '../model/up-next-cards';
import {
  REVEAL_MS,
  checkLookOf,
  pendingSettleOf,
  slotMotionOf,
  type SlotMotion,
} from '../model/up-next-card-motion';
import { cardStatus } from '../model/up-next-status';
import type { SettleAction } from '../model/use-up-next-cards';
import { useRollDirection } from '../model/use-roll-direction';
import { UpNextCheck } from './up-next-check';
import { UP_NEXT_CARD_WIDTH } from './up-next-skeleton';
import { UpNextRate } from './up-next-rate';

const NO_EPISODE = '';
const EPISODES_PER_SEASON_ORDER = 100_000;

const WASH =
  'pointer-events-none absolute end-[30px] top-1/2 size-[560px] translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--success)_30%,transparent)_0,color-mix(in_srgb,var(--success)_12%,transparent)_38%,transparent_70%)] motion-safe:animate-card-wash motion-reduce:hidden';

const STATUS_SLOT = 'block h-[1lh] text-[13px] md:text-sm';

export const ENTERING_MOTION = 'motion-safe:animate-rail-card-enter motion-reduce:animate-fade-in';

const SLOT_MOTION: Record<SlotMotion, string> = {
  leaving:
    'overflow-hidden motion-safe:animate-rail-card-out motion-reduce:animate-rail-card-fade-out',
  returning:
    'overflow-hidden motion-safe:animate-rail-card-in motion-reduce:animate-rail-card-fade-in',
  entering: ENTERING_MOTION,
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

function useMotionSettle(card: ShownCard, onSettle: (action: SettleAction) => void) {
  const pending = pendingSettleOf(card);
  const type = pending?.type;
  const afterMs = pending?.afterMs;
  const mediaItemId = card.item.mediaSummary.id;

  useEffect(() => {
    if (!type) return;
    const timer = setTimeout(() => onSettle({ type, mediaItemId }), afterMs);
    return () => clearTimeout(timer);
  }, [type, afterMs, mediaItemId, onSettle]);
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

  const codeOf = ({ episode }: UpNextItem) =>
    episodeCode({ seasonNumber: episode.season, number: episode.episode }, dict);
  const code = codeOf(item);
  const isShowingTapped = state !== undefined && state.item === item;
  const status = cardStatus(card, now, dict, locale);
  const isDone = status.tone === 'done';
  const direction = useRollDirection(
    item.episode.season * EPISODES_PER_SEASON_ORDER + item.episode.episode,
    isDone,
  );
  const look = checkLookOf(card);
  const outcome = state && 'outcome' in state ? state.outcome : undefined;
  const isCaughtUp = look === 'marked' && outcome === 'caughtUp';
  const slotMotion = slotMotionOf(card, enterDelayMs !== undefined);
  const slotStyle: CSSProperties | undefined =
    slotMotion === 'entering' ? { animationDelay: `${enterDelayMs}ms` } : undefined;

  const action =
    state?.phase === 'rating' ? (
      <UpNextRate label={interpolate(copy.rate, { title: show.title })} onRate={onRate} />
    ) : (
      <UpNextCheck
        look={look}
        isPopping={isCaughtUp}
        label={
          look === 'marked' && state
            ? interpolate(copy.marked, { title: show.title, code: codeOf(state.item) })
            : interpolate(copy.mark, { title: show.title, code })
        }
        isDisabled={state !== undefined}
        onCheck={onCheck}
      />
    );

  return (
    <RailItem
      className={cn(UP_NEXT_CARD_WIDTH, slotMotion && SLOT_MOTION[slotMotion])}
      style={slotStyle}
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
            <span className={STATUS_SLOT}>
              <RollingLine
                id={`${item.episode.id}:${status.text}`}
                direction={direction}
                delayMs={state?.phase === 'locked' && isShowingTapped ? REVEAL_MS : 0}
              >
                <RowStatus tone={status.tone}>{status.text}</RowStatus>
              </RollingLine>
            </span>
          </>
        }
      />
    </RailItem>
  );
}
