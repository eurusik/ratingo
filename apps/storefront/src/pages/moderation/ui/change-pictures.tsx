'use client';

import {
  FixCard,
  PictureCard,
  PictureFrame,
  NamedLanguage,
  PicturePair,
  isPictureField,
  pictureKindOf,
} from '@/entities/fix';
import type {
  ImageKind,
  PictureFixField,
  Revision,
  RevisionDetails,
  RevisionPicture,
} from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

const LINE_ART: Record<ImageKind, { size: string; sizes: string }> = {
  poster: { size: 'w-9 rounded-md', sizes: '36px' },
  backdrop: { size: 'w-20 rounded-lg', sizes: '80px' },
};

interface ChangePicturesProps {
  revision: Revision;
  field: PictureFixField;
}

export function ChangePictures({ revision, field }: ChangePicturesProps) {
  const { dict } = useTranslation();
  const copy = dict.moderation.change;
  const kind = pictureKindOf(field);
  const { pictureBefore, pictureAfter, isBeforeOurs, isAfterOurs } = revision;

  return (
    <section aria-labelledby="changed-field" className="flex flex-col gap-3">
      <h3 id="changed-field" className="text-[15px] font-bold">
        {dict.fixPicture.title[kind]}
      </h3>
      <PicturePair kind={kind}>
        <PictureCard
          kind={kind}
          label={isBeforeOurs || !pictureBefore ? copy.before : copy.beforeFromSource}
          picture={pictureBefore}
          emptyText={copy.noPictureBefore}
          brokenText={copy.pictureGone}
        />
        <PictureCard
          kind={kind}
          label={isAfterOurs || !pictureAfter ? copy.after : copy.afterFromSource}
          tone="accent"
          picture={pictureAfter}
          emptyText={copy.noPictureAfter}
          brokenText={copy.pictureGone}
        />
      </PicturePair>
    </section>
  );
}

export function RestoredPictureNote({ details }: { details: RevisionDetails }) {
  const { restoredFromSource, restoredToNothing } = useTranslation().dict.moderation.change;
  const { field, pictureBefore, restoredPicture } = details;
  if (!isPictureField(field)) return null;
  if (restoredPicture?.image.original === pictureBefore?.image.original) return null;
  const copy = restoredPicture ? restoredFromSource : restoredToNothing;

  return <p className="text-[13px] text-muted">{copy[pictureKindOf(field)]}</p>;
}

interface PictureLineProps {
  kind: ImageKind;
  label: string;
  tone?: 'accent';
  picture: RevisionPicture | null;
}

export function PictureLine({ kind, label, tone, picture }: PictureLineProps) {
  const { dict } = useTranslation();
  if (!picture) {
    return (
      <FixCard label={label} tone={tone}>
        <p className="text-[15px] text-muted">{dict.fixPicture.conflict.none}</p>
      </FixCard>
    );
  }
  const { size, sizes } = LINE_ART[kind];

  return (
    <FixCard
      label={label}
      tone={tone}
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 py-3"
    >
      <PictureFrame
        key={picture.image.medium}
        kind={kind}
        image={picture.image}
        sizes={sizes}
        className={`col-start-1 row-span-2 row-start-1 ${size}`}
      />
      {picture.language ? (
        <NamedLanguage
          use="picture"
          language={picture.language}
          className="col-start-2 text-[15px]"
        />
      ) : (
        <p className="col-start-2 text-[15px]">{dict.fixPicture.title[kind]}</p>
      )}
    </FixCard>
  );
}
