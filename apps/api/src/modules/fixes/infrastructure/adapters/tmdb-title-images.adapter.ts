import { Injectable } from '@nestjs/common';

import { ImageKind } from '@/modules/fixes/domain/constants/image.constants';
import { NO_LANGUAGE } from '@/modules/fixes/domain/constants/language.constants';
import type { TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';
import type { RatedImage, TitleImages } from '@/modules/fixes/domain/entities/title-image.entity';
import type { ITitleImagesPort } from '@/modules/fixes/domain/ports/title-images.port';
import { TmdbAdapter, type TmdbTitleImages } from '@/modules/tmdb/public';

@Injectable()
export class TmdbTitleImagesAdapter implements ITitleImagesPort {
  constructor(private readonly tmdb: TmdbAdapter) {}

  async listImages({ type, tmdbId }: TitleIdentity): Promise<TitleImages> {
    const { posters, backdrops } = await this.tmdb.images.getImages(tmdbId, type);
    return {
      [ImageKind.POSTER]: posters.map(toRatedImage),
      [ImageKind.BACKDROP]: backdrops.map(toRatedImage),
    };
  }
}

function toRatedImage({
  voteAverage,
  language,
  ...image
}: TmdbTitleImages['posters'][number]): RatedImage {
  return { ...image, language: language ?? NO_LANGUAGE, rating: voteAverage };
}
