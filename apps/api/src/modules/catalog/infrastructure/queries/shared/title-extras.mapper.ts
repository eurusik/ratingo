import { ImageMapper } from '@/common/mappers/image.mapper';
import * as schema from '@/database/schema';
import { type TitleExtras } from '@/modules/catalog/domain/types/title-extras.types';
import { toStillsPreview } from '@/modules/catalog/domain/utils/title-stills.utils';
import { type TitleStill } from '@/modules/shared/contracts';

const {
  tagline,
  ageRating,
  usCertification,
  releaseDateYearOnly,
  mobileBackdropPath,
  hiddenStills,
  stillsCheckedAt,
} = schema.mediaItems;

export const TITLE_EXTRAS_SELECT_FIELDS = {
  tagline,
  ageRating,
  usCertification,
  releaseDateYearOnly,
  mobileBackdropPath,
  hiddenStills,
  stillsCheckedAt,
} as const;

export interface TitleExtrasRow {
  tagline: string | null;
  ageRating: string | null;
  usCertification: string | null;
  releaseDateYearOnly: boolean | null;
  mobileBackdropPath: string | null;
  hiddenStills: string[] | null;
  stillsCheckedAt: Date | null;
}

export function mapTitleExtras(row: TitleExtrasRow, stills: readonly TitleStill[]): TitleExtras {
  return {
    tagline: row.tagline,
    ageRating: row.ageRating,
    usCertification: row.usCertification,
    releaseDateYearOnly: row.releaseDateYearOnly ?? false,
    mobileBackdrop: ImageMapper.toBackdrop(row.mobileBackdropPath),
    stills: toStillsPreview(stills),
  };
}
