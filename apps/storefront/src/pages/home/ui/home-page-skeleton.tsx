import {
  CardRailSkeleton,
  HeroSkeleton,
  TileRailSkeleton,
  TopThreeSkeleton,
  UpcomingRailSkeleton,
} from './home-skeletons';

export const HOME_ROOT = 'flex flex-col gap-8 pb-8 md:gap-10';

export function HeroSkeletons() {
  return (
    <>
      <HeroSkeleton />
      <TopThreeSkeleton />
    </>
  );
}

export function HomeFeedSkeleton() {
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

export function HomePageSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy className={HOME_ROOT}>
      <span className="sr-only">{label}</span>
      <HomeFeedSkeleton />
    </div>
  );
}
