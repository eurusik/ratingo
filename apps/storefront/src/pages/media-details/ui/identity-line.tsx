import { Fragment } from 'react';
import { formatReleaseDate } from '@/entities/media';
import { formatCount, interpolate, type Locale } from '@/shared/i18n';
import { formatRuntime } from '../model/details-format';
import type { HeroView } from '../model/hero-view';
import type { HeroDictionary } from '../model/hero-dictionary';
import { FreshNumber, FreshText } from './refresh/fresh-text';
import { ShowStatusChip, UpcomingReleaseChip } from './status-chip';

interface IdentityLineProps {
  view: HeroView;
  locale: Locale;
  dict: HeroDictionary;
}

function lengthOf({ view, locale, dict: { details: dict } }: IdentityLineProps) {
  if (view.type === 'movie') {
    const minutes = view.runtimeMinutes;
    return minutes === undefined
      ? undefined
      : { value: minutes, text: formatRuntime(minutes, dict) };
  }
  const seasons = view.seasonCount;
  return seasons === undefined
    ? undefined
    : { value: seasons, text: formatCount(seasons, dict.seasons, locale) };
}

function datedUpcomingLabel({ view, locale, dict }: IdentityLineProps): string | undefined {
  if (view.type === 'show') {
    if (!view.premiereDate) return undefined;
    const date = formatReleaseDate(locale, view.premiereDate);
    return interpolate(dict.details.upcoming.premiere, { date });
  }
  const release = view.upcomingRelease;
  if (!release) return undefined;
  const date = interpolate(dict.details.upcoming.release, {
    date: formatReleaseDate(locale, release.date),
  });
  return `${date} · ${dict.release[release.kind]}`;
}

function upcomingLabel(props: IdentityLineProps): string | undefined {
  const { view, dict } = props;
  if (view.upcoming === 'undated') return dict.details.upcoming.dateUnknown;
  return view.upcoming === 'dated' ? datedUpcomingLabel(props) : undefined;
}

export function IdentityLine(props: IdentityLineProps) {
  const { view, dict } = props;
  const upcoming = upcomingLabel(props);
  const length = lengthOf(props);
  const showStatus = view.type === 'show' ? view.status : undefined;
  const genres = view.genres.join(', ');
  const numbers = [
    view.year ? { key: 'year', value: <FreshText text={`${view.year}`} /> } : null,
    length ? { key: 'length', value: <FreshNumber {...length} /> } : null,
    view.ageRating ? { key: 'age', value: <FreshText text={view.ageRating} /> } : null,
  ].filter((part) => part !== null);

  return (
    <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-x-3">
      <p className="text-[15px] leading-snug font-medium text-foreground/90 tabular-nums [text-shadow:0_0_12px_color-mix(in_oklab,var(--background)_80%,transparent)] md:text-lg">
        {numbers.map(({ key, value }, index) => (
          <Fragment key={key}>
            {index > 0 ? ' · ' : null}
            {value}
          </Fragment>
        ))}
        {numbers.length > 0 && genres ? (
          <>
            <br className="md:hidden" />
            <span className="hidden md:inline"> · </span>
          </>
        ) : null}
        {genres ? <span className="text-foreground/70">{genres}</span> : null}
      </p>
      {showStatus ? (
        <ShowStatusChip status={showStatus} label={dict.details.showStatus[showStatus]} />
      ) : null}
      {upcoming ? <UpcomingReleaseChip label={upcoming} /> : null}
    </div>
  );
}
