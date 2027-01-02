import { Suspense, type ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { getDictionary, type Locale } from '@/shared/i18n';
import { LaunchReadySignal } from '@/shared/lib';
import { AppearingReveal, Reveal } from '@/shared/ui';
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
  LaunchIntroSection,
  NewEpisodesSection,
  NewReleasesSection,
  PremieresSection,
  TopTenSection,
  UpcomingSection,
} from './home-sections';
import {
  CardRailSkeleton,
  HOME_ROOT,
  HOME_SECTIONS,
  HeroSkeletons,
  HomeFeedSkeleton,
  TileRailSkeleton,
  UpcomingRailSkeleton,
} from './home-skeletons';
import { TrackShowsCard } from './track-shows-card';
import { UpNextSection } from './up-next-section';

const HOME_SECTION = cn(HOME_SECTIONS, 'empty:hidden');

function HomeSection({ children }: { children: ReactNode }) {
  return <Reveal className={HOME_SECTION}>{children}</Reveal>;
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
    <div className={HOME_ROOT}>
      <h1 className="sr-only">{dict.home.heading}</h1>
      <UpNextSection />
      <Suspense fallback={<HomeFeedSkeleton />}>
        <UnlessFeedIsDown feed={feed}>
          <Suspense fallback={null}>
            <WhileCatalogFills feed={feed} />
          </Suspense>
          <Suspense fallback={<HeroSkeletons />}>
            <HomeSection>
              <HeroSection hero={feed.hero} />
            </HomeSection>
          </Suspense>
          <Suspense fallback={<TileRailSkeleton />}>
            <HomeSection>
              <TopTenSection trending={feed.trending} />
            </HomeSection>
          </Suspense>
          <Suspense fallback={<TileRailSkeleton hasAction />}>
            <HomeSection>
              <NewEpisodesSection releases={feed.newEpisodes} />
            </HomeSection>
          </Suspense>
          <Suspense fallback={<CardRailSkeleton />}>
            <HomeSection>
              <NewReleasesSection nowPlaying={feed.nowPlaying} newOnDigital={feed.newOnDigital} />
            </HomeSection>
          </Suspense>
          <Suspense fallback={null}>
            <AppearingReveal className={HOME_SECTION}>
              <PremieresSection premieres={feed.premieres} />
            </AppearingReveal>
          </Suspense>
          <Suspense fallback={<UpcomingRailSkeleton />}>
            <HomeSection>
              <UpcomingSection upcoming={feed.upcoming} />
            </HomeSection>
          </Suspense>
          <TrackShowsCard />
          <Suspense fallback={null}>
            <LaunchIntroSection trending={feed.trending} />
          </Suspense>
        </UnlessFeedIsDown>
        <LaunchReadySignal />
      </Suspense>
    </div>
  );
}
