'use client';

import { FixCard, PictureFrame } from '@/entities/fix';
import type { RevisionStill } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { ArtLine } from './change-pictures';

const STILL_SIZES = '(min-width: 768px) 328px, 100vw';

export function ChangeStill({ still: { image, kind } }: { still: RevisionStill }) {
  const copy = useTranslation().dict.moderation.change;

  return (
    <section aria-labelledby="changed-field" className="flex flex-col gap-3 md:max-w-90">
      <h3 id="changed-field" className="text-[15px] font-bold">
        {copy.still.heading[kind]}
      </h3>
      <FixCard label={copy.still.label[kind]} tone={kind === 'hidden' ? 'plain' : 'accent'}>
        <PictureFrame
          key={image.medium}
          kind="backdrop"
          image={image}
          sizes={STILL_SIZES}
          brokenText={copy.pictureGone}
          className="w-full rounded-[14px]"
        />
      </FixCard>
    </section>
  );
}

interface StillLineProps {
  still: RevisionStill;
  label: string;
  tone?: 'accent';
  name: string;
}

export function StillLine({ still: { image }, ...line }: StillLineProps) {
  return <ArtLine {...line} kind="backdrop" picture={{ image, language: null }} />;
}
