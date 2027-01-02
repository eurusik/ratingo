'use client';

import {
  FixCard,
  PictureCard,
  PictureFrame,
  NamedLanguage,
  PicturePair,
  isPictureField,
  pictureKindOf,
  pictureNameOf,
} from '@/entities/fix';
import type {
  ImageKind,
  PictureFixField,
  Revision,
  RevisionDetails,
  RevisionPicture,
} from '@/shared/api';
import { useTranslation, type Dictionary } from '@/shared/i18n';

const LINE_ART: Record<ImageKind, { size: string; sizes: string }> = {
  poster: { size: 'w-9 rounded-md', sizes: '36px' },
  backdrop: { size: 'w-20 rounded-lg', sizes: '80px' },
};

function pictureTitleOf(field: PictureFixField, { fixPicture, moderation }: Dictionary): string {
  const name = pictureNameOf(field);
  return name === 'mobileBackdrop' ? moderation.change.mobileBackdrop : fixPicture.title[name];
}

function isOnSharedBackdrop(field: PictureFixField): boolean {
  return pictureNameOf(field) === 'mobileBackdrop';
}

interface ChangePicturesProps {
  revision: Revision;
  field: PictureFixField;
}

export function ChangePictures({ revision, field }: ChangePicturesProps) {
  const { dict } = useTranslation();
  const copy = dict.moderation.change;
  const kind = pictureKindOf(field);
  const { pictureBefore, pictureAfter, isBeforeOurs, isAfterOurs } = revision;
  const sharedBackdrop = isOnSharedBackdrop(field) ? copy.sharedBackdrop : undefined;

  return (
    <section aria-labelledby="changed-field" className="flex flex-col gap-3">
      <h3 id="changed-field" className="text-[15px] font-bold">
        {pictureTitleOf(field, dict)}
      </h3>
      <PicturePair kind={kind}>
        <PictureCard
          kind={kind}
          label={isBeforeOurs || !pictureBefore ? copy.before : copy.beforeFromSource}
          picture={pictureBefore}
          emptyText={sharedBackdrop ?? copy.noPictureBefore}
          brokenText={copy.pictureGone}
        />
        <PictureCard
          kind={kind}
          label={isAfterOurs || !pictureAfter ? copy.after : copy.afterFromSource}
          tone="accent"
          picture={pictureAfter}
          emptyText={sharedBackdrop ?? copy.noPictureAfter}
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

interface LineProps {
  label: string;
  tone?: 'accent';
}

interface ArtLineProps extends LineProps {
  kind: ImageKind;
  picture: RevisionPicture;
  name: string;
}

export function ArtLine({ kind, label, tone, picture, name }: ArtLineProps) {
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
        <p className="col-start-2 text-[15px]">{name}</p>
      )}
    </FixCard>
  );
}

interface PictureLineProps extends LineProps {
  field: PictureFixField;
  picture: RevisionPicture | null;
}

export function PictureLine({ field, picture, ...line }: PictureLineProps) {
  const { dict } = useTranslation();
  if (!picture) {
    return (
      <FixCard {...line}>
        <p className="text-[15px] text-muted">
          {isOnSharedBackdrop(field)
            ? dict.moderation.change.sharedBackdrop
            : dict.fixPicture.conflict.none}
        </p>
      </FixCard>
    );
  }
  return (
    <ArtLine
      {...line}
      kind={pictureKindOf(field)}
      picture={picture}
      name={pictureTitleOf(field, dict)}
    />
  );
}
