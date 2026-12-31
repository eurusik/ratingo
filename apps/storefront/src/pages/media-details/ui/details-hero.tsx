import type { ReactNode } from 'react';
import { BROWSE_ROUTE } from '@/shared/config';
import type { Locale } from '@/shared/i18n';
import { watchingNowLabel } from '../model/details-format';
import { browseHrefFor } from '../model/details-routes';
import { DETAILS_REVEAL } from '../model/details-reveal';
import type { HeroDictionary } from '../model/hero-dictionary';
import type { HeroView } from '../model/hero-view';
import { DetailsBreadcrumbs } from './details-breadcrumbs';
import { DETAILS_HERO_GRID, DETAILS_HERO_TEXT } from './details-hero-grid';
import { HeroTitle, TitleText } from './hero-title';
import { IdentityLine } from './identity-line';
import { HeroPoster } from './published-pictures';
import { SecondaryTitleLine } from './secondary-title-line';
import { WatchingNowBadge } from './watching-now-badge';

interface DetailsHeroProps {
  view: HeroView;
  locale: Locale;
  dict: HeroDictionary;
  backdrop: ReactNode;
  actions: ReactNode;
}

export function DetailsHero({ view, locale, dict, backdrop, actions }: DetailsHeroProps) {
  const crumbs = [
    { label: dict.details.breadcrumb.browse, href: BROWSE_ROUTE },
    { label: dict.details.breadcrumb[view.type], href: browseHrefFor(view.type) },
    { label: <TitleText mediaItemId={view.mediaItemId} title={view.title} /> },
  ];

  return (
    <div className="relative -mt-(--page-top) pb-2 md:-mx-(--page-gutter) md:pb-14">
      {backdrop}
      <div className="relative flex flex-col gap-7 px-4 pt-55 md:gap-16 md:px-(--page-gutter) md:pt-[calc(var(--page-top)+1.5rem)]">
        <DetailsBreadcrumbs label={dict.details.breadcrumb.label} crumbs={crumbs} />
        <div className={DETAILS_HERO_GRID}>
          <div className="[grid-area:poster] md:self-end">
            <HeroPoster
              mediaItemId={view.mediaItemId}
              type={view.type}
              posterUrl={view.posterUrl}
              posterPlaceholderUrl={view.posterPlaceholderUrl}
            />
          </div>
          {view.watchingNow === undefined ? null : (
            <div {...DETAILS_REVEAL} className="hidden [grid-area:badge] md:block">
              <WatchingNowBadge
                label={watchingNowLabel(dict, locale, view.watchingNow, view.totalWatchers)}
              />
            </div>
          )}
          <div className={DETAILS_HERO_TEXT}>
            <div
              {...DETAILS_REVEAL}
              className="flex min-w-0 flex-col gap-2 [grid-area:title] md:gap-2.5"
            >
              <HeroTitle mediaItemId={view.mediaItemId} title={view.title} />
              <SecondaryTitleLine
                mediaItemId={view.mediaItemId}
                title={view.title}
                originalTitle={view.originalTitle}
                originalLanguage={view.originalLanguage}
                englishTitle={view.englishTitle}
              />
            </div>
            <div {...DETAILS_REVEAL} className="min-w-0 [grid-area:meta]">
              <IdentityLine view={view} locale={locale} dict={dict} />
            </div>
          </div>
          <div {...DETAILS_REVEAL} className="min-w-0 [grid-area:actions] md:max-w-180 md:pb-2">
            {actions}
          </div>
        </div>
      </div>
    </div>
  );
}
