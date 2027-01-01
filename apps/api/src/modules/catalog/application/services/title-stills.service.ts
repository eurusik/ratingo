import { Inject, Injectable } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { MovieNotFoundError, ShowNotFoundError } from '@/modules/catalog/domain/errors';
import {
  type ITitleStillsRepository,
  TITLE_STILLS_REPOSITORY,
} from '@/modules/catalog/domain/repositories/title-stills.repository.interface';
import { type TitleStills } from '@/modules/catalog/domain/types/title-stills.types';

@Injectable()
export class TitleStillsService {
  constructor(
    @Inject(TITLE_STILLS_REPOSITORY)
    private readonly titleStills: ITitleStillsRepository,
  ) {}

  async getStills(type: MediaType, slug: string): Promise<TitleStills> {
    const items = await this.titleStills.findVisibleBySlug(type, slug);
    if (items === null) {
      throw type === MediaType.MOVIE ? new MovieNotFoundError(slug) : new ShowNotFoundError(slug);
    }
    return { total: items.length, items };
  }
}
