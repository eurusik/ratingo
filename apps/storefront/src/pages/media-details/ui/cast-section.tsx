import { ScrollShadow } from '@heroui/react';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { KnownPeopleScope, KnownPersonFan, KnownPersonNote } from '@/features/known-people';
import { CharacterRoleLine, PersonAvatar } from '@/entities/person';
import { getDictionary, interpolate, type Locale } from '@/shared/i18n';
import type { MediaType } from '@/shared/api';
import { mediaCastRoute } from '@/shared/config';
import { PERSON_ART_SOURCE, formatCompactCount } from '@/shared/lib';
import { FAN_HOST, ForwardLink, SectionFooterLink } from '@/shared/ui';
import type { CastMember } from '../model/credits';
import { CAST_CARD_DESKTOP_VISIBILITY, CAST_ROW, castFooterVisibility } from './cast-row-layout';
import { DetailsSection } from './details-section';

const CAST_CARD = 'flex flex-col items-center gap-1.5 text-center md:gap-2';

const CAST_LINK = `${CAST_CARD} ${FAN_HOST} rounded-2xl text-foreground no-underline [@media(hover:hover)]:hover:text-accent`;

function CastCard({ member, order }: { member: CastMember; order: number }) {
  const content = (
    <>
      <span className="relative">
        <span {...PERSON_ART_SOURCE} className="block rounded-full">
          <PersonAvatar
            name={member.name}
            photoUrl={member.photoUrl}
            pixels={88}
            className="size-18 text-[22px] font-bold md:size-22 md:text-[26px]"
          />
        </span>
        {member.tmdbId ? <KnownPersonFan tmdbId={member.tmdbId} size="card" order={order} /> : null}
      </span>
      <span className="line-clamp-2 text-[13px] leading-tight font-semibold md:text-sm">
        {member.name}
        {member.tmdbId ? <KnownPersonNote tmdbId={member.tmdbId} /> : null}
      </span>
      {member.role ? (
        <CharacterRoleLine
          role={member.role}
          className="justify-center text-xs leading-tight md:text-[13px]"
        />
      ) : null}
    </>
  );

  return member.href ? (
    <ForwardLink href={member.href} rel={member.rel} prefetch={false} className={CAST_LINK}>
      {content}
    </ForwardLink>
  ) : (
    <div className={CAST_CARD}>{content}</div>
  );
}

function CastRow({ cast, label }: { cast: CastMember[]; label: string }) {
  return (
    <ScrollShadow
      orientation="horizontal"
      visibility="none"
      hideScrollBar
      tabIndex={cast.every((member) => member.href) ? undefined : 0}
      role="region"
      aria-label={label}
      className="-mx-4 snap-x scroll-px-4 overscroll-x-contain rounded-xl md:mx-0 md:overflow-visible"
    >
      <ul className={CAST_ROW}>
        {cast.map((member, order) => (
          <li
            key={member.id}
            className={cn('w-21 snap-start md:w-auto', CAST_CARD_DESKTOP_VISIBILITY[order])}
          >
            <CastCard member={member} order={order} />
          </li>
        ))}
      </ul>
    </ScrollShadow>
  );
}

interface CastSectionProps {
  mediaItemId: string;
  type: MediaType;
  slug: string;
  cast: CastMember[];
  castCount: number;
  locale: Locale;
}

export function CastSection({
  mediaItemId,
  type,
  slug,
  cast,
  castCount,
  locale,
}: CastSectionProps) {
  const dict = getDictionary(locale).details.cast;
  const total = Math.max(castCount, cast.length);
  const hasMoreCast = total > cast.length;

  return (
    <KnownPeopleScope mediaItemId={mediaItemId}>
      <DetailsSection id="details-cast" title={dict.title}>
        <div className="flex flex-col gap-4 @container md:gap-6">
          <CastRow cast={cast} label={dict.title} />
          <SectionFooterLink
            href={mediaCastRoute(type, slug)}
            className={castFooterVisibility(cast.length, hasMoreCast)}
          >
            {interpolate(pluralize(total, dict.allCount, locale), {
              count: formatCompactCount(locale, total),
            })}
          </SectionFooterLink>
        </div>
      </DetailsSection>
    </KnownPeopleScope>
  );
}
