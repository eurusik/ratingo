import { Suspense } from 'react';
import {
  MediaReviewsSection,
  ReviewsBoardSkeleton,
  type ReviewedMedia,
} from '@/widgets/media-reviews';
import { packSeasons, type TrackingState } from '@/entities/episode';
import { HOME_ROUTE } from '@/shared/config';
import { getDictionary, type Locale } from '@/shared/i18n';
import { AfterNavigationTransition, Reveal } from '@/shared/ui';
import { watchingNowLabel } from '../model/details-format';
import type { MediaDetailsView as View } from '../model/details-view';
import { toHeroView } from '../model/hero-view';
import { MOVING_BLOCK } from '../model/refresh/moving-block';
import { toPageFacts } from '../model/refresh/page-facts';
import { toPageSnapshot } from '../model/refresh/page-snapshot';
import { AboutSection } from './about-section';
import { CastSection } from './cast-section';
import { DetailsHero } from './details-hero';
import { DetailsTopBar } from './details-top-bar';
import { FactsCard } from './facts-card';
import { HeroActions, type PageMedia } from './hero-actions';
import { RatingsPanel } from './ratings-panel';
import { RevealAfterSkeleton } from './reveal-after-skeleton';
import { MyViewings } from './my-viewings';
import { PageHeroProvider } from './page-hero-context';
import { PublishedBackdrop } from './published-pictures';
import { PageFootage } from './page-footage';
import { MovingBlocks } from './refresh/moving-blocks';
import { PageRefresh } from './refresh/page-refresh';

function reviewedMediaOf({ mediaItemId, type, slug, title }: View): ReviewedMedia {
  return { mediaItemId, type, slug, title };
}

function actionMediaOf(view: View, trackingState: TrackingState | undefined): PageMedia {
  if (view.type === 'movie') {
    return { ...reviewedMediaOf(view), upcoming: view.upcoming };
  }
  return {
    ...reviewedMediaOf(view),
    upcoming: view.upcoming,
    trackingState,
    showId: view.showId,
    seasonCount: view.seasonCount,
    episodeCount: view.episodeCount,
  };
}

interface MediaDetailsViewProps {
  view: View;
  locale: Locale;
  trackingState?: TrackingState;
}

export function MediaDetailsView({ view, locale, trackingState }: MediaDetailsViewProps) {
  const dict = getDictionary(locale);
  const heroView = toHeroView(view);

  return (
    <PageRefresh
      mediaItemId={view.mediaItemId}
      snapshot={toPageSnapshot(view)}
      facts={toPageFacts(view)}
    >
      <article className="flex flex-col gap-7 pb-10 md:gap-10">
        <RevealAfterSkeleton />
        <PageHeroProvider view={heroView}>
          <DetailsTopBar
            media={{
              ...reviewedMediaOf(view),
              showId: view.type === 'show' ? view.showId : undefined,
            }}
            backHref={HOME_ROUTE}
            watchingLabel={
              view.watchingNow === undefined
                ? undefined
                : watchingNowLabel(dict, locale, view.watchingNow)
            }
          />
          <DetailsHero
            view={heroView}
            locale={locale}
            dict={dict}
            backdrop={
              <PublishedBackdrop
                mediaItemId={view.mediaItemId}
                url={view.backdropUrl}
                mobileUrl={view.mobileBackdropUrl}
              />
            }
            actions={
              <HeroActions
                media={actionMediaOf(view, trackingState)}
                packedSeasons={view.type === 'show' ? packSeasons(view.seasons) : undefined}
              />
            }
          />
          <MovingBlocks className="relative flex flex-col gap-7 px-4 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:gap-x-12 md:gap-y-12 md:px-0">
            <div className="md:col-span-2">
              <RatingsPanel view={view} locale={locale} />
              <MyViewings media={reviewedMediaOf(view)} />
            </div>
            <div className="flex min-w-0 flex-col gap-7 md:gap-11 md:self-start">
              <AboutSection
                media={reviewedMediaOf(view)}
                tagline={view.tagline}
                overview={view.overview}
              />
              <PageFootage
                mediaItemId={view.mediaItemId}
                type={view.type}
                slug={view.slug}
                title={view.title}
                pageTrailers={view.trailers}
                stills={view.stills}
              />
              {view.credits.cast.length > 0 ? (
                <CastSection
                  mediaItemId={view.mediaItemId}
                  type={view.type}
                  slug={view.slug}
                  cast={view.credits.cast}
                  castCount={view.castCount}
                  locale={locale}
                />
              ) : null}
            </div>
            <aside {...MOVING_BLOCK} className="md:self-start">
              <FactsCard view={view} locale={locale} />
            </aside>
            <div {...MOVING_BLOCK} className="md:col-span-2">
              <Suspense fallback={<ReviewsBoardSkeleton label={dict.common.loading} />}>
                <AfterNavigationTransition>
                  <Reveal>
                    <MediaReviewsSection media={reviewedMediaOf(view)} community={view.community} />
                  </Reveal>
                </AfterNavigationTransition>
              </Suspense>
            </div>
          </MovingBlocks>
        </PageHeroProvider>
      </article>
    </PageRefresh>
  );
}
