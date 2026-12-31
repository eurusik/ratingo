'use client';

import { FixCard, NamedLanguage, TrailerFrame, TrailerVideo } from '@/entities/fix';
import type { LoggedTrailer, RevisionDetails, RevisionTrailer } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { trailerChangeOf } from '../model/trailer-changes';

const VIDEO_SIZES = '(min-width: 768px) 360px, 100vw';

const LINE_ART_SIZES = '80px';

function TrailerText({ name, language }: LoggedTrailer) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-[15px] leading-snug font-semibold break-words">{name}</p>
      <NamedLanguage use="trailer" language={language} className="text-[13px] text-muted" />
    </div>
  );
}

export function ChangeTrailer({ trailer }: { trailer: RevisionTrailer }) {
  const { dict } = useTranslation();
  const copy = dict.moderation.change;
  const { key, before, after } = trailer;
  const change = trailerChangeOf(trailer);
  const current = after ?? before;
  if (!current) return null;
  const video = <TrailerVideo videoKey={key} name={current.name} sizes={VIDEO_SIZES} />;

  return (
    <section aria-labelledby="changed-field" className="flex flex-col gap-3 md:max-w-90">
      <h3 id="changed-field" className="text-[15px] font-bold">
        {copy.trailer.heading[change]}
      </h3>
      {change === 'edited' && before && after ? (
        <>
          {video}
          <FixCard label={copy.before}>
            <TrailerText {...before} />
          </FixCard>
          <FixCard label={copy.after} tone="accent">
            <TrailerText {...after} />
          </FixCard>
        </>
      ) : (
        <FixCard
          label={copy.trailer.label[change === 'edited' ? 'returned' : change]}
          tone={change === 'hidden' || change === 'removed' ? 'plain' : 'accent'}
          className="gap-2.5"
        >
          {video}
          <TrailerText {...current} />
        </FixCard>
      )}
    </section>
  );
}

export function RestoredTrailerNote({ trailer, restoredTrailer }: RevisionDetails) {
  const copy = useTranslation().dict.moderation.change.trailer;
  const before = trailer?.before;
  if (!before || before.isHidden) return null;
  const isSame =
    restoredTrailer?.name === before.name && restoredTrailer.language === before.language;
  if (isSame) return null;

  return (
    <p className="text-[13px] text-muted">
      {restoredTrailer ? copy.restoredFromSource : copy.restoredToNothing}
    </p>
  );
}

interface TrailerLineProps {
  label: string;
  tone?: 'accent';
  videoKey: string;
  text: string;
}

export function TrailerLine({ label, tone, videoKey, text }: TrailerLineProps) {
  return (
    <FixCard
      label={label}
      tone={tone}
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 py-3"
    >
      <TrailerFrame
        videoKey={videoKey}
        sizes={LINE_ART_SIZES}
        className="col-start-1 row-span-2 row-start-1 w-20 rounded-lg"
      />
      <p className="col-start-2 text-[15px] leading-snug break-words">{text}</p>
    </FixCard>
  );
}
