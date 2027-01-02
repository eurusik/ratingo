import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { PosterTileSkeleton, posterGridClass } from '@/entities/media';
import { PERSON_ART_TARGET } from '@/shared/lib';
import {
  ArrivingArt,
  DETAILS_HERO_BLEED,
  GlassTopBarSkeleton,
  Rail,
  RailItem,
  SubPageBackLinkSkeleton,
} from '@/shared/ui';
import { FILMOGRAPHY_PAGE_SIZE } from '../model/filmography-paging';
import {
  FILMOGRAPHY_BODY,
  FILMOGRAPHY_HEAD,
  FILMOGRAPHY_HEADER_AREA,
  FILMOGRAPHY_MENUS_AREA,
  FILMOGRAPHY_SECTION,
} from './filmography-layout';
import {
  PERSON_BIO_BLOCK,
  PERSON_FOLLOW_BLOCK,
  PERSON_GLOW_FADE,
  PERSON_GLOW_FRAME,
  PERSON_HERO_ACTIONS_AREA,
  PERSON_HERO_BACK,
  PERSON_HERO_BIO_AREA,
  PERSON_HERO_FRAME,
  PERSON_HERO_GRID,
  PERSON_HERO_PHOTO_AREA,
  PERSON_HERO_TITLE_AREA,
  PERSON_IDENTITY_TEXT,
} from './person-hero-layout';
import { WarmPersonProgress } from './warm-person-progress';

const BIO_LINES = [
  { line: 'first', visibility: '', width: 'w-full' },
  { line: 'second', visibility: '', width: 'w-full' },
  { line: 'third', visibility: '', width: 'w-full' },
  { line: 'fourth', visibility: '', width: 'w-2/3 md:w-full' },
  { line: 'fifth', visibility: 'hidden md:flex', width: 'w-full' },
  { line: 'sixth', visibility: 'hidden md:flex', width: 'w-2/3' },
] as const;

const RAIL_TILES = [
  { tile: 'first', visibility: '' },
  { tile: 'second', visibility: '' },
  { tile: 'third', visibility: '' },
  { tile: 'fourth', visibility: '' },
  { tile: 'fifth', visibility: 'hidden md:block' },
  { tile: 'sixth', visibility: 'hidden md:block' },
  { tile: 'seventh', visibility: 'hidden lg:block' },
  { tile: 'eighth', visibility: 'hidden xl:block' },
  { tile: 'ninth', visibility: 'hidden 2xl:block' },
] as const;

const PHONE_GRID_TILES = 18;

const GRID_TILES = Array.from({ length: FILMOGRAPHY_PAGE_SIZE }, (_, index) => ({
  tile: `tile-${index + 1}`,
  visibility: index < PHONE_GRID_TILES ? '' : 'hidden sm:block',
}));

function TextLine({
  lineClassName,
  barClassName,
}: {
  lineClassName: string;
  barClassName: string;
}) {
  return (
    <div className={cn('flex items-center', lineClassName)}>
      <Skeleton className={`rounded-full ${barClassName}`} />
    </div>
  );
}

function SectionHeaderSkeleton({ hasPager = false }: { hasPager?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 md:px-0">
      <div className="flex min-h-tap items-center justify-between gap-3">
        <Skeleton className="h-5 w-40 rounded-full" />
        {hasPager ? (
          <div className="hidden gap-1.5 md:pointer-fine:flex">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function HeroSkeleton() {
  return (
    <div data-person-block="hero" className={PERSON_HERO_FRAME}>
      <div className={PERSON_HERO_BACK}>
        <SubPageBackLinkSkeleton />
      </div>
      <div className={PERSON_HERO_GRID}>
        <div className={PERSON_HERO_PHOTO_AREA}>
          <span
            {...PERSON_ART_TARGET}
            className="relative block aspect-2/3 w-full overflow-hidden rounded-[14px] md:rounded-[20px]"
          >
            <ArrivingArt fallback={<Skeleton className="size-full rounded-none" />} />
          </span>
        </div>
        <div className={PERSON_HERO_TITLE_AREA}>
          <TextLine
            lineClassName="h-[1.05em] text-[30px] md:text-[52px]"
            barClassName="h-[0.8em] w-4/5"
          />
          <TextLine
            lineClassName={`h-[1.375em] ${PERSON_IDENTITY_TEXT}`}
            barClassName="h-[0.75em] w-36 md:w-72"
          />
        </div>
        <div className={PERSON_HERO_ACTIONS_AREA}>
          <div className={PERSON_FOLLOW_BLOCK}>
            <Skeleton className="h-13 w-full rounded-full md:w-36" />
            <TextLine
              lineClassName="h-[1.5em] justify-center text-[13px] md:justify-start"
              barClassName="h-[0.8em] w-72 max-w-full"
            />
          </div>
        </div>
        <div className={PERSON_HERO_BIO_AREA}>
          <div className={PERSON_BIO_BLOCK}>
            <div className="flex flex-col">
              {BIO_LINES.map(({ line, visibility, width }) => (
                <TextLine
                  key={line}
                  lineClassName={`h-[1.625em] text-[15px] md:text-base ${visibility}`}
                  barClassName={`h-[0.7em] ${width}`}
                />
              ))}
            </div>
            <TextLine lineClassName="h-7" barClassName="h-3.5 w-24" />
          </div>
        </div>
      </div>
    </div>
  );
}

function RailSkeleton() {
  return (
    <div data-person-block="known-for" aria-hidden className="flex flex-col gap-2">
      <SectionHeaderSkeleton hasPager />
      <Rail label="" itemSize="tile" memoryKey="person-skeleton">
        {RAIL_TILES.map(({ tile, visibility }) => (
          <RailItem key={tile}>
            <div className={`w-24 md:w-full ${visibility}`}>
              <PosterTileSkeleton />
            </div>
          </RailItem>
        ))}
      </Rail>
    </div>
  );
}

function FilmographySkeleton() {
  return (
    <div data-person-block="filmography" className={FILMOGRAPHY_SECTION}>
      <div className={FILMOGRAPHY_HEAD}>
        <div className={FILMOGRAPHY_HEADER_AREA}>
          <SectionHeaderSkeleton />
        </div>
        <div className={FILMOGRAPHY_MENUS_AREA}>
          <div className="ms-auto flex h-11 items-center px-2 md:ms-0">
            <Skeleton className="h-4 w-21 rounded-full" />
          </div>
        </div>
      </div>
      <div className={FILMOGRAPHY_BODY}>
        <div className={posterGridClass(false)}>
          {GRID_TILES.map(({ tile, visibility }) => (
            <div key={tile} className={visibility}>
              <PosterTileSkeleton />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PersonSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="relative isolate flex flex-col gap-7 pb-10 md:gap-10">
      <span className="sr-only">{label}</span>
      <div aria-hidden className={`${DETAILS_HERO_BLEED} ${PERSON_GLOW_FRAME}`}>
        <Skeleton className="absolute inset-0 rounded-none" />
        <div className="hero-fade absolute inset-0" />
        <div className={PERSON_GLOW_FADE} />
      </div>
      <WarmPersonProgress />
      <GlassTopBarSkeleton />
      <HeroSkeleton />
      <RailSkeleton />
      <FilmographySkeleton />
    </div>
  );
}
