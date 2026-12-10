import { Inject, Injectable } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { MovieNotFoundError, ShowNotFoundError } from '@/modules/catalog/domain/errors';
import {
  type IMediaCreditsRepository,
  MEDIA_CREDITS_REPOSITORY,
} from '@/modules/catalog/domain/repositories/media-credits.repository.interface';
import {
  type CrewPage,
  type MovieCastPage,
  type ShowCastPage,
  type TitleCreditsRecord,
} from '@/modules/catalog/domain/types/title-credits.types';
import { groupMovieCast, groupShowCast } from '@/modules/catalog/domain/utils/cast-groups.utils';
import { creditCountsOf } from '@/modules/catalog/domain/utils/credit-counts.utils';
import { groupCrew } from '@/modules/catalog/domain/utils/crew-groups.utils';

import { TitleCreditsRefreshRequester } from './title-credits-refresh-requester.service';

@Injectable()
export class TitleCreditsService {
  constructor(
    @Inject(MEDIA_CREDITS_REPOSITORY)
    private readonly mediaCredits: IMediaCreditsRepository,
    private readonly creditsRefresh: TitleCreditsRefreshRequester,
  ) {}

  async getMovieCast(slug: string): Promise<MovieCastPage> {
    const { credits } = await this.findOrThrow(MediaType.MOVIE, slug);
    return { ...creditCountsOf(credits), ...groupMovieCast(credits.cast) };
  }

  async getShowCast(slug: string): Promise<ShowCastPage> {
    const { credits, totalEpisodes } = await this.findOrThrow(MediaType.SHOW, slug);
    return { ...creditCountsOf(credits), ...groupShowCast(credits.cast, totalEpisodes) };
  }

  async getCrew(type: MediaType, slug: string): Promise<CrewPage> {
    const { credits } = await this.findOrThrow(type, slug);
    return { ...creditCountsOf(credits), ...groupCrew(credits.crew) };
  }

  private async findOrThrow(type: MediaType, slug: string): Promise<TitleCreditsRecord> {
    const record = await this.mediaCredits.findBySlug(type, slug);
    if (record === null) {
      throw type === MediaType.MOVIE ? new MovieNotFoundError(slug) : new ShowNotFoundError(slug);
    }
    void this.creditsRefresh.requestWhenMissing(record);
    return record;
  }
}
