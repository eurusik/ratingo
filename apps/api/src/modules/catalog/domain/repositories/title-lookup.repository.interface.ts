import { type MediaType } from '@/common/enums/media-type.enum';
import { type TitleSlugMatch } from '@/modules/catalog/domain/types/title-resolution.types';

export interface ITitleLookupRepository {
  findBySlug(type: MediaType, slug: string): Promise<TitleSlugMatch | null>;
  findByTmdbId(type: MediaType, tmdbId: number): Promise<TitleSlugMatch | null>;
  findReadySlugByOriginalTitle(type: MediaType, titleWords: string): Promise<string | null>;
}

export const TITLE_LOOKUP_REPOSITORY = Symbol('TITLE_LOOKUP_REPOSITORY');
