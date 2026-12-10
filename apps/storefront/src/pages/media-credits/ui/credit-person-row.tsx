'use client';

import { KnownPersonFan, KnownPersonNote } from '@/features/known-people';
import { PersonAvatar } from '@/entities/person';
import { HighlightedText, MediaRow } from '@/shared/ui';
import { episodesLabel } from '../model/credit-groups';
import type { RowMatch } from '../model/credit-search';
import { CREDIT_AVATAR } from './credit-avatar';
import { useCreditLabels } from './use-credit-labels';

export function CreditPersonRow({ match, order }: { match: RowMatch; order: number }) {
  const labels = useCreditLabels();
  const { row } = match;

  return (
    <MediaRow
      href={row.href}
      rel={row.rel}
      prefetch={false}
      artGap="wide"
      title={
        <>
          <HighlightedText text={row.name} range={match.name} />
          <KnownPersonNote tmdbId={row.tmdbId} />
        </>
      }
      identity={
        row.role ? (
          <span className="block truncate">
            <HighlightedText text={row.role} range={match.role} />
          </span>
        ) : null
      }
      art={
        <span className="relative shrink-0">
          <PersonAvatar
            name={row.name}
            photoUrl={row.photoUrl}
            pixels={52}
            className={CREDIT_AVATAR}
          />
          <KnownPersonFan tmdbId={row.tmdbId} size="row" order={order} />
        </span>
      }
      action={
        row.episodeCount === undefined ? undefined : (
          <span className="shrink-0 text-[13px] text-muted tabular-nums md:text-sm">
            {episodesLabel(row.episodeCount, labels)}
          </span>
        )
      }
    />
  );
}
