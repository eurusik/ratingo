'use client';

import { KnownPersonFan, KnownPersonNote } from '@/features/known-people';
import { CharacterRoleLine, PersonAvatar } from '@/entities/person';
import { PERSON_ART_SOURCE } from '@/shared/lib';
import { FAN_HOST, ForwardLink, HighlightedText } from '@/shared/ui';
import { cn } from '@ratingo/web-core/lib';
import { episodesLabel } from '../model/credit-groups';
import type { RowMatch } from '../model/credit-search';
import { CREDIT_AVATAR, CREDIT_ROW } from './credit-avatar';
import { useCreditLabels } from './use-credit-labels';

const ROW_LINK = cn(
  CREDIT_ROW,
  FAN_HOST,
  'rounded-xl text-foreground no-underline outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus [@media(hover:hover)]:hover:text-accent',
);

export function CreditPersonRow({ match, order }: { match: RowMatch; order: number }) {
  const labels = useCreditLabels();
  const { row } = match;

  return (
    <ForwardLink href={row.href} rel={row.rel} className={ROW_LINK}>
      <span className="relative shrink-0">
        <span {...PERSON_ART_SOURCE} className="block rounded-full">
          <PersonAvatar
            name={row.name}
            photoUrl={row.photoUrl}
            pixels={56}
            className={CREDIT_AVATAR}
          />
        </span>
        <KnownPersonFan tmdbId={row.tmdbId} size="row" order={order} />
      </span>
      <span className="ms-2.5 flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-base font-semibold">
          <HighlightedText text={row.name} range={match.name} />
          <KnownPersonNote tmdbId={row.tmdbId} />
        </span>
        {row.role ? (
          <CharacterRoleLine role={row.role} className="text-sm">
            <HighlightedText text={row.role.role} range={match.role} />
          </CharacterRoleLine>
        ) : null}
      </span>
      {row.episodeCount === undefined ? null : (
        <span className="shrink-0 text-[13px] text-muted tabular-nums md:text-sm">
          {episodesLabel(row.episodeCount, labels)}
        </span>
      )}
    </ForwardLink>
  );
}
