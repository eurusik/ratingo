import { Inject, Injectable, Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import { tvMazeSeasonEpisodes } from '@/modules/ingestion/domain/episode-pairing';
import {
  appendTmdbTails,
  fillSeasonAirDates,
  latestAiredDate,
  mergeTmdbEpisodeDetails,
  regularEpisodeTotal,
  type TailedSeasons,
} from '@/modules/ingestion/domain/episode-sync-merge';
import {
  type NormalizedMedia,
  type NormalizedSeason,
} from '@/modules/ingestion/domain/models/normalized-media.model';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

@Injectable()
export class EpisodeMergeService {
  private readonly logger = new Logger(EpisodeMergeService.name);

  constructor(
    private readonly tmdbEpisodeSources: TmdbEpisodeSourcesService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async merge(media: NormalizedMedia, type: MediaType): Promise<NormalizedMedia> {
    const seasons = media.details?.seasons;
    if (type !== MediaType.SHOW || !seasons?.length) return media;

    const nowMs = this.clock.now().getTime();
    const { seasons: withDetails, appended } = await this.withTmdbEpisodeDetails(
      media.externalIds.tmdbId,
      seasons,
      nowMs,
    );
    const merged = fillSeasonAirDates(withDetails);
    return {
      ...media,
      details: {
        ...media.details,
        seasons: merged,
        totalEpisodes: appended > 0 ? regularEpisodeTotal(merged) : media.details?.totalEpisodes,
        lastAirDate: latestAiredDate(merged, nowMs) ?? media.details?.lastAirDate,
      },
    };
  }

  private async withTmdbEpisodeDetails(
    tmdbId: number,
    seasons: NormalizedSeason[],
    nowMs: number,
  ): Promise<TailedSeasons> {
    const episodesBySeason = tvMazeSeasonEpisodes(seasons);
    if (episodesBySeason.size === 0) return { seasons, appended: 0 };

    try {
      const { episodes, failedSeasons } = await this.tmdbEpisodeSources.fetch(
        tmdbId,
        episodesBySeason,
      );
      if (failedSeasons.length > 0) {
        this.logger.warn({
          message: 'TMDB episode details missing for some seasons',
          tmdbId,
          failedSeasons,
        });
      }
      return appendTmdbTails(mergeTmdbEpisodeDetails(seasons, episodes, nowMs), episodes.localized);
    } catch (err) {
      this.logger.warn({
        message: 'TMDB episode details merge failed',
        tmdbId,
        error: errorMessage(err),
      });
      return { seasons, appended: 0 };
    }
  }
}
