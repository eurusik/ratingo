import { ImageMapper } from '@/common/mappers/image.mapper';
import type { ImageData } from '@/common/types';
import type { SavedUpload } from '@/modules/fixes/application/services/image-uploads.service';
import type { ImageChoice } from '@/modules/fixes/application/services/title-images.service';
import type { FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';
import { ImageKind, type ImageKindType } from '@/modules/fixes/domain/constants/image.constants';
import type { FixPlace, PlaceTexts } from '@/modules/fixes/domain/entities/fix-place.entity';
import type {
  RevisionDetails,
  RevisionPicture,
  RevisionRecord,
} from '@/modules/fixes/domain/entities/revision-record.entity';
import type { TitleImage } from '@/modules/fixes/domain/entities/title-image.entity';
import {
  isPictureField,
  maxFixLength,
  PICTURE_FIELDS,
  TEXT_FIELDS,
} from '@/modules/fixes/domain/policies/fix-field.registry';

import type {
  FixContextDto,
  FixPlaceQueryDto,
  RevisionDetailsDto,
  RevisionDto,
  RevisionPictureDto,
  TitleImageDto,
  TitleImagesDto,
  UploadedImageDto,
} from '../dto';

export function toFixPlace({
  mediaItemId,
  seasonNumber,
  episodeNumber,
}: FixPlaceQueryDto): FixPlace {
  return {
    mediaItemId,
    address:
      seasonNumber === undefined || episodeNumber === undefined
        ? null
        : { seasonNumber, episodeNumber },
  };
}

export function toFixContextDto({
  anchor,
  texts,
  pictures,
  facts,
  usCertification,
  trailerCount,
}: PlaceTexts): FixContextDto {
  return {
    anchor,
    texts: texts.map((text) => ({
      ...text,
      canClear: text.isOurs && TEXT_FIELDS[text.field].clearable,
      maxLength: maxFixLength(text.field, text.text),
    })),
    pictures: pictures.map(({ field, text: path, isOurs, changedBy }) => ({
      field,
      path,
      image: path === null ? null : toImage(PICTURE_FIELDS[field].imageKind, path),
      isOurs,
      changedBy,
    })),
    facts: facts.map(({ text: value, sourceText: sourceValue, ...fact }) => ({
      ...fact,
      value,
      sourceValue,
    })),
    usCertification,
    trailerCount,
  };
}

export function toTitleImagesDto(
  kind: ImageKindType,
  {
    current,
    currentMobile,
    own,
    images,
    hasSourceFailed,
    originalLanguage,
    blockedLanguages,
  }: ImageChoice,
  { canUpload }: { canUpload: boolean },
): TitleImagesDto {
  const toDto = ({ path, language, width, height }: TitleImage): TitleImageDto => ({
    path,
    image: toImage(kind, path),
    language,
    width,
    height,
  });
  return {
    current,
    currentMobile,
    own: own.map(toDto),
    tmdb: images.map(toDto),
    hasTmdbFailed: hasSourceFailed,
    canUpload,
    originalLanguage,
    blockedLanguages,
  };
}

export function toUploadedImageDto(
  kind: ImageKindType,
  { path, width, height, wasCropped }: SavedUpload,
): UploadedImageDto {
  return { path, image: toImage(kind, path), width, height, wasCropped };
}

export function toRevisionDto({
  seq: _,
  address,
  title,
  ...revision
}: RevisionRecord): RevisionDto {
  const { posterPath, ...titleRest } = title;
  return {
    ...revision,
    title: { ...titleRest, poster: ImageMapper.toPoster(posterPath) },
    pictureBefore: toRevisionPictureDto(revision.field, revision.pictureBefore),
    pictureAfter: toRevisionPictureDto(revision.field, revision.pictureAfter),
    still: revision.still && {
      image: toImage(ImageKind.BACKDROP, revision.still.path),
      kind: revision.still.kind,
    },
    seasonNumber: address?.seasonNumber ?? null,
    episodeNumber: address?.episodeNumber ?? null,
  };
}

export function toRevisionDetailsDto({
  revision,
  laterChanges,
  restoredPicture,
  ...details
}: RevisionDetails): RevisionDetailsDto {
  return {
    ...toRevisionDto(revision),
    ...details,
    restoredPicture: toRevisionPictureDto(revision.field, restoredPicture),
    laterChanges: laterChanges.map(toRevisionDto),
  };
}

function toRevisionPictureDto(
  field: FixFieldType,
  picture: RevisionPicture | null,
): RevisionPictureDto | null {
  if (!picture || !isPictureField(field)) return null;
  return {
    image: toImage(PICTURE_FIELDS[field].imageKind, picture.path),
    language: picture.language,
  };
}

function toImage(kind: ImageKindType, path: string): ImageData {
  return kind === ImageKind.POSTER ? ImageMapper.toPoster(path) : ImageMapper.toBackdrop(path);
}
