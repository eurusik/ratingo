'use client';

import { useMemo, useRef } from 'react';
import type { PersonCredit } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { Rail, RailItem, RailPager, SectionHeader } from '@/shared/ui';
import { toCreditTile } from '../model/person-credits';
import { CreditPosterTile } from './credit-poster-tile';

const SECTION_ID = 'person-known-for';

export function KnownForRail({ credits }: { credits: readonly PersonCredit[] }) {
  const { dict } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const tiles = useMemo(() => credits.map((credit) => toCreditTile(credit, dict)), [credits, dict]);
  const title = dict.personPage.knownFor;

  return (
    <section
      data-person-block="known-for"
      aria-labelledby={SECTION_ID}
      className="flex flex-col gap-2"
    >
      <SectionHeader
        id={SECTION_ID}
        title={title}
        trailing={<RailPager scrollerRef={scroller} />}
      />
      <Rail label={title} itemSize="tile" scrollerRef={scroller} memoryKey={SECTION_ID}>
        {tiles.map((tile) => (
          <RailItem key={tile.key}>
            <div className="w-24 md:w-full">
              <CreditPosterTile tile={tile} isCompact />
            </div>
          </RailItem>
        ))}
      </Rail>
    </section>
  );
}
