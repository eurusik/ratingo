import { ScrollShadow } from '@heroui/react';
import { pluralize } from '@ratingo/web-core/lib';
import {
  KnownFacesCount,
  KnownPeopleScope,
  KnownPersonFan,
  KnownPersonNote,
} from '@/features/known-people';
import { PersonAvatar } from '@/entities/person';
import { getDictionary, interpolate, type Locale } from '@/shared/i18n';
import type { MediaType } from '@/shared/api';
import { mediaCastRoute } from '@/shared/config';
import { formatCompactCount } from '@/shared/lib';
import { FAN_HOST, ForwardLink, SectionAllLink, SectionFooterLink } from '@/shared/ui';
import type { CastMember, CreditName, Credits } from '../model/credits';
import { DetailsSection } from './details-section';

const CAST_CARD = 'flex flex-col items-center gap-1.5 text-center md:gap-2';

const CAST_LINK = `${CAST_CARD} ${FAN_HOST} rounded-2xl text-foreground no-underline [@media(hover:hover)]:hover:text-accent`;

const CAST_COUNT_NOTE = 'ms-2 text-[15px] font-semibold text-muted tabular-nums md:text-base';

const CREW_LINK =
  'text-inherit underline decoration-foreground/30 underline-offset-4 transition-[text-decoration-color] motion-reduce:transition-none [@media(hover:hover)]:hover:decoration-foreground';

function CrewNames({ people }: { people: CreditName[] }) {
  return people.map((person, index) => (
    <span key={person.id}>
      {index > 0 ? ', ' : null}
      {person.href ? (
        <ForwardLink href={person.href} rel={person.rel} prefetch={false} className={CREW_LINK}>
          {person.name}
        </ForwardLink>
      ) : (
        person.name
      )}
    </span>
  ));
}

function CastCard({ member, order }: { member: CastMember; order: number }) {
  const content = (
    <>
      <span className="relative">
        <PersonAvatar
          name={member.name}
          photoUrl={member.photoUrl}
          pixels={88}
          className="size-18 text-[22px] font-bold md:size-22 md:text-[26px]"
        />
        {member.tmdbId ? <KnownPersonFan tmdbId={member.tmdbId} size="card" order={order} /> : null}
      </span>
      <span className="line-clamp-2 text-[13px] leading-tight font-semibold md:text-sm">
        {member.name}
        {member.tmdbId ? <KnownPersonNote tmdbId={member.tmdbId} /> : null}
      </span>
      {member.character ? (
        <span className="text-xs leading-tight text-muted md:text-[13px]">{member.character}</span>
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

function CrewLine({
  type,
  credits,
  locale,
}: {
  type: MediaType;
  credits: Credits;
  locale: Locale;
}) {
  const dict = getDictionary(locale).details.cast;
  const groups =
    type === 'show'
      ? [{ label: dict.creators, people: credits.creators }]
      : [
          { label: dict.directing, people: credits.directors },
          { label: dict.writing, people: credits.writers },
        ];
  const shown = groups.filter((group) => group.people.length > 0);

  if (shown.length === 0) return null;

  return (
    <p className="mt-2.5 text-sm text-foreground/85 md:text-[15px]">
      {shown.map((group, index) => (
        <span key={group.label}>
          {index > 0 ? ' · ' : null}
          <span className="text-muted">{group.label}</span> <CrewNames people={group.people} />
        </span>
      ))}
    </p>
  );
}

function CastCarousel({ cast, label }: { cast: CastMember[]; label: string }) {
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
      <ul className="flex w-max gap-5 ps-4 pe-4.5 md:grid md:w-full md:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] md:gap-x-5 md:gap-y-6 md:px-0">
        {cast.map((member, order) => (
          <li key={member.id} className="w-21 snap-start md:w-auto">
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
  credits: Credits;
  castCount: number;
  locale: Locale;
}

export function CastSection({
  mediaItemId,
  type,
  slug,
  credits,
  castCount,
  locale,
}: CastSectionProps) {
  const dict = getDictionary(locale).details.cast;
  const title = dict.title;
  const castCountLabel = formatCompactCount(locale, castCount);
  const count = castCount > 0 ? castCountLabel : undefined;
  const allHref = mediaCastRoute(type, slug);
  const hasMoreCast = castCount > credits.cast.length;

  return (
    <KnownPeopleScope mediaItemId={mediaItemId}>
      <DetailsSection
        id="details-cast"
        title={title}
        count={count}
        countNote={<KnownFacesCount className={CAST_COUNT_NOTE} />}
        trailing={
          hasMoreCast ? (
            <SectionAllLink href={allHref} label={dict.allLabel}>
              {dict.all}
            </SectionAllLink>
          ) : null
        }
      >
        {credits.cast.length > 0 ? <CastCarousel cast={credits.cast} label={title} /> : null}
        <CrewLine type={type} credits={credits} locale={locale} />
        {hasMoreCast ? (
          <div className="mt-2 flex flex-col">
            <SectionFooterLink href={allHref}>
              {interpolate(pluralize(castCount, dict.allCount, locale), { count: castCountLabel })}
            </SectionFooterLink>
          </div>
        ) : null}
      </DetailsSection>
    </KnownPeopleScope>
  );
}
