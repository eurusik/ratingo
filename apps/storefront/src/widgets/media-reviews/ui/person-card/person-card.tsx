'use client';

import { useQuery } from '@tanstack/react-query';
import { pluralize } from '@ratingo/web-core/lib';
import { Tv } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { ImageAvatar, SectionError } from '@/shared/ui';
import {
  bannerHue,
  joinedSince,
  progressHereText,
} from '@/widgets/media-reviews/model/person-card/person-card-copy';
import { personCardQuery } from '@/widgets/media-reviews/model/person-card/person-card-query';
import { useReviewsActions } from '../reviews-context';
import { PersonCardSkeleton } from './person-card-skeleton';

const AVATAR_PIXELS = 64;

function Stat({ value, label }: { value: number; label: string }) {
  const { locale } = useTranslation();
  return (
    <span className="flex flex-col">
      <b className="text-[22px] leading-tight font-extrabold tabular-nums">
        {value.toLocaleString(locale)}
      </b>
      <span className="text-[13px] text-muted">{label}</span>
    </span>
  );
}

export function PersonCard({ userId }: { userId: string }) {
  const { dict, locale } = useTranslation();
  const { media, viewerId } = useReviewsActions();
  const { data, isPending, refetch } = useQuery(
    personCardQuery(userId, media.mediaItemId, viewerId),
  );
  const copy = dict.reviews.person;

  if (isPending) return <PersonCardSkeleton label={dict.common.loading} />;
  if (!data) {
    return (
      <SectionError title={copy.failed} onRetry={() => void refetch()} className="min-h-60 p-5" />
    );
  }

  const here = progressHereText(data.progressHere, dict);
  return (
    <div className="flex flex-col">
      <span
        aria-hidden
        className="h-18"
        style={{ background: `oklch(0.42 0.07 ${bannerHue(data.username)})` }}
      />
      <div className="flex flex-col gap-4 px-5 pb-5">
        <ImageAvatar
          aria-hidden
          name={data.username}
          src={data.avatarUrl}
          pixels={AVATAR_PIXELS}
          className="-mt-8 size-16 text-[22px] font-bold ring-4 ring-overlay"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <b className="truncate text-lg font-bold">{data.username}</b>
          <span className="text-sm text-muted">{joinedSince(data.joinedAt, locale, dict)}</span>
        </div>
        {data.tracked ? (
          <div className="grid grid-cols-2 gap-2">
            <Stat
              value={data.tracked.shows}
              label={pluralize(data.tracked.shows, copy.shows, locale)}
            />
            <Stat
              value={data.tracked.movies}
              label={pluralize(data.tracked.movies, copy.movies, locale)}
            />
          </div>
        ) : null}
        {here ? (
          <p className="flex items-center gap-2 text-sm text-foreground/85">
            <Tv aria-hidden className="size-4 shrink-0 text-muted" />
            {here}
          </p>
        ) : null}
        <button
          type="button"
          disabled
          className="flex min-h-tap cursor-default items-center justify-center rounded-full bg-default text-[15px] font-semibold text-muted"
        >
          {copy.profileSoon}
        </button>
      </div>
    </div>
  );
}
