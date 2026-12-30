import type { ReactNode } from 'react';
import { MediaTypeIcon } from '@/entities/media';
import { BROWSE_ROUTE, DESKTOP_MEDIA_QUERY, tmdbPosterSrcSet } from '@/shared/config';
import { getDictionary, type Locale } from '@/shared/i18n';
import { SHARED_ART_TARGET } from '@/shared/lib';
import {
  ArrivingArt,
  BackdropPicture,
  DETAILS_HERO_ART,
  DETAILS_HERO_BLEED,
  DownscaledBlur,
  ReturningImage,
} from '@/shared/ui';
import { watchingNowLabel } from '../model/details-format';
import { browseHrefFor } from '../model/details-routes';
import { DETAILS_REVEAL } from '../model/details-reveal';
import type { MediaDetailsView } from '../model/details-view';
import { DetailsBreadcrumbs } from './details-breadcrumbs';
import {
  DETAILS_HERO_BLUR_MASK,
  DETAILS_HERO_FADE,
  DETAILS_HERO_GRID,
  DETAILS_HERO_TEXT,
} from './details-hero-grid';
import { HeroTitle, TitleText } from './hero-title';
import { IdentityLine } from './identity-line';
import { SecondaryTitleLine } from './secondary-title-line';
import { WatchingNowBadge } from './watching-now-badge';

const HERO_POSTER_WIDTHS = ['w185', 'w342', 'w500'] as const;

const DETAILS_BACKDROP_FOCUS = 'object-top md:object-[center_25%]';

function HeroBackdrop({ url, largeUrl }: { url?: string; largeUrl?: string }) {
  return (
    <div {...DETAILS_REVEAL} aria-hidden className={DETAILS_HERO_BLEED}>
      {url ? (
        <>
          <div className="absolute inset-x-0 top-0 bottom-2">
            <BackdropPicture
              url={url}
              wideUrl={largeUrl}
              className={DETAILS_BACKDROP_FOCUS}
              isPriority
            />
          </div>
          <div
            className={`absolute inset-x-0 top-0 bottom-2 overflow-hidden ${DETAILS_HERO_BLUR_MASK}`}
          >
            <DownscaledBlur>
              <BackdropPicture
                url={url}
                wideUrl={largeUrl}
                className={`scale-110 ${DETAILS_BACKDROP_FOCUS}`}
              />
            </DownscaledBlur>
          </div>
        </>
      ) : null}
      <div className={`absolute inset-0 ${DETAILS_HERO_FADE}`} />
      <div className="md:hero-fade-side absolute inset-0" />
    </div>
  );
}

function Poster({ view }: { view: MediaDetailsView }) {
  return (
    <span
      {...SHARED_ART_TARGET}
      style={
        view.posterPlaceholderUrl
          ? { backgroundImage: `url(${JSON.stringify(view.posterPlaceholderUrl)})` }
          : undefined
      }
      className={DETAILS_HERO_ART}
    >
      {view.posterUrl ? (
        <>
          <ArrivingArt />
          <ReturningImage
            src={view.posterUrl}
            srcSet={tmdbPosterSrcSet(view.posterUrl, HERO_POSTER_WIDTHS)}
            alt=""
            fill
            unoptimized
            loading="eager"
            sizes={`${DESKTOP_MEDIA_QUERY} 240px, 80px`}
            className="object-cover"
          />
        </>
      ) : (
        <span className="flex size-full items-center justify-center text-muted">
          <MediaTypeIcon type={view.type} className="size-8" />
        </span>
      )}
    </span>
  );
}

interface DetailsHeroProps {
  view: MediaDetailsView;
  locale: Locale;
  actions: ReactNode;
}

export function DetailsHero({ view, locale, actions }: DetailsHeroProps) {
  const dict = getDictionary(locale);
  const crumbs = [
    { label: dict.details.breadcrumb.browse, href: BROWSE_ROUTE },
    { label: dict.details.breadcrumb[view.type], href: browseHrefFor(view.type) },
    { label: <TitleText mediaItemId={view.mediaItemId} title={view.title} /> },
  ];

  return (
    <div className="relative -mt-(--page-top) pb-2 md:-mx-(--page-gutter) md:pb-14">
      <HeroBackdrop url={view.backdropUrl} largeUrl={view.backdropLargeUrl} />
      <div className="relative flex flex-col gap-7 px-4 pt-55 md:gap-16 md:px-(--page-gutter) md:pt-[calc(var(--page-top)+1.5rem)]">
        <DetailsBreadcrumbs label={dict.details.breadcrumb.label} crumbs={crumbs} />
        <div className={DETAILS_HERO_GRID}>
          <div className="[grid-area:poster] md:self-end">
            <Poster view={view} />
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
              <IdentityLine view={view} locale={locale} />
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
