import { Inject, Injectable, Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import { alignableTvMazeEpisodes } from '@/modules/ingestion/domain/alignable-episodes';
import { tmdbEpisodesAfterLastPair } from '@/modules/ingestion/domain/episode-alignment-plan';
import {
  appendTmdbTails,
  fillSeasonAirDates,
  latestAiredDate,
  mergeTmdbEpisodeDetails,
  regularEpisodeTotal,
  type TailedSeasons,
} from '@/modules/ingestion/domain/episode-sync-merge';
import { twinsByEpisode } from '@/modules/ingestion/domain/episode-twins';
import {
  type NormalizedMedia,
  type NormalizedSeason,
} from '@/modules/ingestion/domain/models/normalized-media.model';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { EpisodeAlignmentService, type PendingAlignment } from './episode-alignment.service';

export interface MergedMedia {
  media: NormalizedMedia;
  alignment: PendingAlignment | null;
}

interface MergedSeasons extends TailedSeasons {
  alignment: PendingAlignment | null;
}

@Injectable()
export class EpisodeMergeService {
  private readonly logger = new Logger(EpisodeMergeService.name);

  constructor(
    private readonly episodeAlignment: EpisodeAlignmentService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async merge(media: NormalizedMedia, type: MediaType): Promise<MergedMedia> {
    const seasons = media.details?.seasons;
    if (type !== MediaType.SHOW || !seasons?.length) return { media, alignment: null };

    const nowMs = this.clock.now().getTime();
    const {
      seasons: withDetails,
      appended,
      alignment,
    } = await this.withTmdbEpisodeDetails(media.externalIds.tmdbId, seasons, nowMs);
    const merged = fillSeasonAirDates(withDetails);
    return {
      media: {
        ...media,
        details: {
          ...media.details,
          seasons: merged,
          totalEpisodes: appended > 0 ? regularEpisodeTotal(merged) : media.details?.totalEpisodes,
          lastAirDate: latestAiredDate(merged, nowMs) ?? media.details?.lastAirDate,
        },
      },
      alignment,
    };
  }

  async saveAlignment(tmdbId: number, alignment: PendingAlignment): Promise<void> {
    try {
      await this.episodeAlignment.saveForShow(tmdbId, alignment);
    } catch (err) {
      this.logger.warn({
        message: 'Episode alignment save failed',
        tmdbId,
        error: errorMessage(err),
      });
    }
  }

  private async withTmdbEpisodeDetails(
    tmdbId: number,
    seasons: NormalizedSeason[],
    nowMs: number,
  ): Promise<MergedSeasons> {
    const ours = alignableTvMazeEpisodes(seasons);
    if (ours.length === 0) return { seasons, appended: 0, alignment: null };

    try {
      const resolved = await this.episodeAlignment.align({
        showId: await this.episodeAlignment.findShowId(tmdbId),
        tmdbId,
        seasons: seasons.map(({ number }) => number),
        ours,
      });
      if (resolved.failedSeasons.length > 0) {
        this.logger.warn({
          message: 'TMDB episode details missing for some seasons',
          tmdbId,
          failedSeasons: resolved.failedSeasons,
        });
      }
      const twins = twinsByEpisode(resolved.records, resolved.localized);
      const tailed = appendTmdbTails(
        mergeTmdbEpisodeDetails(seasons, twins, nowMs),
        tmdbEpisodesAfterLastPair(resolved.records, resolved.localized),
      );
      return { ...tailed, alignment: resolved.pending };
    } catch (err) {
      this.logger.warn({
        message: 'TMDB episode details merge failed',
        tmdbId,
        error: errorMessage(err),
      });
      return { seasons, appended: 0, alignment: null };
    }
  }
}
