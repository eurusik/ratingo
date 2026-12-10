'use client';

import { useMemo, useRef } from 'react';
import { ReleaseTile, type ReleaseNote } from '@/entities/media';
import type { PersonCredit } from '@/shared/api';
import { useTranslation, type Dictionary } from '@/shared/i18n';
import { Rail, RailItem, RailPager, SectionHeader } from '@/shared/ui';
import { creditRolesNote, toCreditTile } from '../model/person-credits';
import { MissingCreditTile } from './missing-credit-tile';

const SECTION_ID = 'person-coming-up';

function roleNote(groups: PersonCredit['creditGroups'], dict: Dictionary): ReleaseNote | undefined {
  const text = creditRolesNote(groups, dict);
  return text ? { text, tone: 'muted' } : undefined;
}

export function ComingUpRail({ credits }: { credits: readonly PersonCredit[] }) {
  const { dict } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const tiles = useMemo(() => credits.map((credit) => toCreditTile(credit, dict)), [credits, dict]);
  const title = dict.personPage.comingUp;

  return (
    <section
      data-person-block="coming-up"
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
            {tile.kind === 'catalog' ? (
              <ReleaseTile
                media={tile.media}
                posterUrl={tile.media.posterUrl}
                date={tile.credit.releaseDate ?? undefined}
                dateLabel={dict.personPage.comingUpDate}
                note={roleNote(tile.credit.creditGroups, dict)}
              />
            ) : (
              <div className="w-24 md:w-full">
                <MissingCreditTile
                  type={tile.credit.mediaType}
                  title={tile.title}
                  posterUrl={tile.credit.poster?.small}
                  posterSize="rank"
                />
              </div>
            )}
          </RailItem>
        ))}
      </Rail>
    </section>
  );
}
