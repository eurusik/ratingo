import { Skeleton } from '@heroui/react';
import { PosterTileSkeleton, posterGridClass } from '@/entities/media';
import { DETAILS_HERO_BLEED, GlassTopBarSkeleton, Rail, RailItem } from '@/shared/ui';
import {
  FILMOGRAPHY_BODY,
  FILMOGRAPHY_CHIPS_AREA,
  FILMOGRAPHY_HEAD,
  FILMOGRAPHY_HEADER_AREA,
  FILMOGRAPHY_MENUS_AREA,
  FILMOGRAPHY_SECTION,
} from './filmography-layout';
import {
  PERSON_BIO_BLOCK,
  PERSON_FOLLOW_BLOCK,
  PERSON_GLOW_FRAME,
  PERSON_HERO_ACTIONS_AREA,
  PERSON_HERO_BIO_AREA,
  PERSON_HERO_FRAME,
  PERSON_HERO_GRID,
  PERSON_HERO_PHOTO_AREA,
  PERSON_HERO_ROW,
  PERSON_HERO_TITLE_AREA,
  PERSON_IDENTITY_TEXT,
} from './person-hero-layout';

const BIO_LINES = [
  { line: 'first', width: 'w-full' },
  { line: 'second', width: 'w-full' },
  { line: 'third', width: 'w-full' },
  { line: 'last', width: 'w-2/3' },
] as const;

const RAIL_TILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] as const;

const ROLE_CHIP_WIDTHS = ['w-32', 'w-28', 'w-36'] as const;

const GRID_TILES = Array.from({ length: 12 }, (_, index) => `tile-${index + 1}`);

function TextLine({
  lineClassName,
  barClassName,
}: {
  lineClassName: string;
  barClassName: string;
}) {
  return (
    <div className={`flex items-center ${lineClassName}`}>
      <Skeleton className={`rounded-full ${barClassName}`} />
    </div>
  );
}

function SectionHeaderSkeleton({ hasCaption = false }: { hasCaption?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 md:px-0">
      <div className="flex min-h-tap items-center">
        <Skeleton className="h-5 w-40 rounded-full" />
      </div>
      {hasCaption ? <TextLine lineClassName="h-4" barClassName="h-3 w-14" /> : null}
    </div>
  );
}

function HeroSkeleton() {
  return (
    <div className={PERSON_HERO_FRAME}>
      <div className={PERSON_HERO_ROW}>
        <div className={PERSON_HERO_GRID}>
          <div className={PERSON_HERO_PHOTO_AREA}>
            <Skeleton className="aspect-2/3 w-full rounded-[14px] md:rounded-[20px]" />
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
                barClassName="h-[0.8em] w-72"
              />
            </div>
          </div>
          <div className={PERSON_HERO_BIO_AREA}>
            <div className={PERSON_BIO_BLOCK}>
              <div className="flex flex-col">
                {BIO_LINES.map(({ line, width }) => (
                  <TextLine
                    key={line}
                    lineClassName="h-[1.625em] text-[15px] md:text-base"
                    barClassName={`h-[0.7em] ${width}`}
                  />
                ))}
              </div>
              <TextLine lineClassName="h-7 md:hidden" barClassName="h-3.5 w-24" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RailSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-2">
      <SectionHeaderSkeleton />
      <Rail label="" itemSize="tile" memoryKey="person-skeleton">
        {RAIL_TILES.map((tile) => (
          <RailItem key={tile}>
            <div className="w-24 md:w-full">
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
    <div className={FILMOGRAPHY_SECTION}>
      <div className={FILMOGRAPHY_HEAD}>
        <div className={FILMOGRAPHY_HEADER_AREA}>
          <SectionHeaderSkeleton hasCaption />
        </div>
        <div className={`${FILMOGRAPHY_CHIPS_AREA} flex gap-1 overflow-hidden`}>
          {ROLE_CHIP_WIDTHS.map((width) => (
            <Skeleton key={width} className={`h-11 shrink-0 rounded-full ${width}`} />
          ))}
        </div>
        <div className={FILMOGRAPHY_MENUS_AREA}>
          <div className="ms-auto flex h-11 items-center px-2 md:ms-0">
            <Skeleton className="h-4 w-21 rounded-full" />
          </div>
        </div>
      </div>
      <div className={FILMOGRAPHY_BODY}>
        <div className={posterGridClass(false)}>
          {GRID_TILES.map((tile) => (
            <PosterTileSkeleton key={tile} />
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
      </div>
      <GlassTopBarSkeleton />
      <HeroSkeleton />
      <RailSkeleton />
      <FilmographySkeleton />
    </div>
  );
}
