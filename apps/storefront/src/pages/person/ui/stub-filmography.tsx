'use client';

import { Button, Spinner } from '@heroui/react';
import { PosterTileSkeleton, posterGridClass } from '@/entities/media';
import { useTranslation } from '@/shared/i18n';
import { SectionHeader } from '@/shared/ui';
import type { StubStatus } from '../model/use-person-page';

const SECTION_ID = 'person-filmography';

const ONE_ROW_OF_TILES = [
  { slot: 'first', visibility: '' },
  { slot: 'second', visibility: '' },
  { slot: 'third', visibility: '' },
  { slot: 'fourth', visibility: 'hidden sm:block' },
  { slot: 'fifth', visibility: 'hidden md:block' },
  { slot: 'sixth', visibility: 'hidden xl:block' },
  { slot: 'seventh', visibility: 'hidden 2xl:block' },
] as const;

function OneRowOfTiles() {
  return (
    <div aria-hidden className={posterGridClass(false)}>
      {ONE_ROW_OF_TILES.map(({ slot, visibility }) => (
        <div key={slot} className={visibility}>
          <PosterTileSkeleton />
        </div>
      ))}
    </div>
  );
}

interface StubFilmographyProps {
  status: Exclude<StubStatus, 'complete'>;
  onRetry: () => void;
}

export function StubFilmography({ status, onRetry }: StubFilmographyProps) {
  const { dict } = useTranslation();
  const isLoading = status === 'loading';

  return (
    <section aria-labelledby={SECTION_ID} aria-busy={isLoading} className="flex flex-col gap-2">
      <SectionHeader id={SECTION_ID} title={dict.personPage.filmography} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 md:px-0">
        <p role="status" className="flex items-center gap-2 text-[13px] text-muted">
          {isLoading ? <Spinner size="sm" aria-hidden /> : null}
          {isLoading ? dict.personPage.stubLoading : dict.personPage.stubFailed}
        </p>
        {isLoading ? null : (
          <Button variant="secondary" size="sm" onPress={onRetry} className="phone-tap-target">
            {dict.common.retry}
          </Button>
        )}
      </div>
      {isLoading ? (
        <div className="px-4 pt-1 md:px-0">
          <OneRowOfTiles />
        </div>
      ) : null}
    </section>
  );
}
