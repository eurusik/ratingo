import { ImageMapper } from '@/common/mappers/image.mapper';
import type { FixPlace, PlaceTexts } from '@/modules/fixes/domain/entities/fix-place.entity';
import type {
  RevisionDetails,
  RevisionRecord,
} from '@/modules/fixes/domain/entities/revision-record.entity';
import { FIX_FIELDS, maxFixLength } from '@/modules/fixes/domain/policies/fix-field.registry';

import type { FixContextDto, FixPlaceQueryDto, RevisionDetailsDto, RevisionDto } from '../dto';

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

export function toFixContextDto({ anchor, texts }: PlaceTexts): FixContextDto {
  return {
    anchor,
    texts: texts.map((text) => ({
      ...text,
      canClear: text.isOurs && FIX_FIELDS[text.field].clearable,
      maxLength: maxFixLength(text.field, text.text),
    })),
  };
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
    seasonNumber: address?.seasonNumber ?? null,
    episodeNumber: address?.episodeNumber ?? null,
  };
}

export function toRevisionDetailsDto({
  revision,
  laterChanges,
  ...details
}: RevisionDetails): RevisionDetailsDto {
  return {
    ...toRevisionDto(revision),
    ...details,
    laterChanges: laterChanges.map(toRevisionDto),
  };
}
