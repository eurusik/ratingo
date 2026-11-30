import { Suspense, type ReactNode } from 'react';
import { getDictionary, type Locale } from '@/shared/i18n';
import {
  feedSections,
  feedSectionSizes,
  startHomeFeed,
  type HomeFeed,
} from '../api/load-home-feed';
import { anySectionLoads, isCatalogFilling } from '../model/home-feed';
import { CatalogFilling } from './catalog-filling';
import { HomeOutage } from './home-outage';
import {
  HeroSection,
  NewEpisodesSection,
  NewReleasesSection,
  PremieresSection,
  TopTenSection,
  UpcomingSection,
} from './home-sections';
import {
  CardRailSkeleton,
  HeroSkeleton,
  TileRailSkeleton,
  TopThreeSkeleton,
  UpcomingRailSkeleton,
} from './home-skeletons';
import { TrackShowsCard } from './track-shows-card';

function HeroSkeletons() {
  return (
    <>
      <HeroSkeleton />
      <TopThreeSkeleton />
    </>
  );
}

function HomeFeedSkeleton() {
  return (
    <>
      <HeroSkeletons />
      <TileRailSkeleton />
      <TileRailSkeleton hasAction />
      <CardRailSkeleton />
      <UpcomingRailSkeleton />
    </>
  );
}

async function UnlessFeedIsDown({ feed, children }: { feed: HomeFeed; children: ReactNode }) {
  const isUp = await anySectionLoads(feedSections(feed));
  return isUp ? children : <HomeOutage />;
}

async function WhileCatalogFills({ feed }: { feed: HomeFeed }) {
  const isFilling = await isCatalogFilling(feedSectionSizes(feed));
  return isFilling ? <CatalogFilling /> : null;
}

export function HomePage({ locale }: { locale: Locale }) {
  const dict = getDictionary(locale);
  const feed = startHomeFeed();

  return (
    <div className="flex flex-col gap-8 pb-8 md:gap-10">
      <h1 className="sr-only">{dict.home.heading}</h1>
      <Suspense fallback={<HomeFeedSkeleton />}>
        <UnlessFeedIsDown feed={feed}>
          <Suspense fallback={null}>
            <WhileCatalogFills feed={feed} />
          </Suspense>
          <Suspense fallback={<HeroSkeletons />}>
            <HeroSection hero={feed.hero} />
          </Suspense>
          <Suspense fallback={<TileRailSkeleton />}>
            <TopTenSection trending={feed.trending} />
          </Suspense>
          <Suspense fallback={<TileRailSkeleton hasAction />}>
            <NewEpisodesSection releases={feed.newEpisodes} />
          </Suspense>
          <Suspense fallback={<CardRailSkeleton />}>
            <NewReleasesSection nowPlaying={feed.nowPlaying} newOnDigital={feed.newOnDigital} />
          </Suspense>
          <Suspense fallback={null}>
            <PremieresSection premieres={feed.premieres} />
          </Suspense>
          <Suspense fallback={<UpcomingRailSkeleton />}>
            <UpcomingSection upcoming={feed.upcoming} />
          </Suspense>
          <TrackShowsCard />
        </UnlessFeedIsDown>
      </Suspense>
    </div>
  );
}
