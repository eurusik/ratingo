import { type MediaType } from '@/common/enums/media-type.enum';
import { ImageMapper } from '@/common/mappers/image.mapper';
import { type UserMediaSummary } from '@/modules/user-media/domain/repositories/user-media-state.repository.interface';

export interface MediaSummaryRow {
  id: string;
  type: string;
  title: string;
  slug: string;
  posterPath: string | null;
  releaseDate: Date | null;
  qualityScore: number | null;
}

export function toMediaSummary(media: MediaSummaryRow): UserMediaSummary {
  return {
    id: media.id,
    type: media.type as MediaType,
    title: media.title,
    slug: media.slug,
    poster: ImageMapper.toPoster(media.posterPath),
    releaseDate: media.releaseDate,
    qualityScore: media.qualityScore,
  };
}
