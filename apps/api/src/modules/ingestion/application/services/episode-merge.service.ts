import { Inject, Injectable, Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import { alignableTvMazeEpisodes } from '@/modules/ingestion/domain/alignable-episodes';
import { tmdbEpisodesAfterLastPair } from '@/modules/ingestion/domain/episode-alignment-plan';
import {
  hasTmdbEpisodesWithoutOriginal,
  seasonsMissingOriginalTitles,
  withEnglishOriginalTitles,
  withSourceTitleLanguage,
  withStoredOriginalTitles,
} from '@/modules/ingestion/domain/episode-original-title';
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
  type EpisodesBySeason,
  type PairedTmdbSeasons,
} from '@/modules/ingestion/domain/models/episode-sources.model';
import {
  type NormalizedMedia,
  type NormalizedSeason,
} from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  EPISODE_ORIGINAL_TITLES_REPOSITORY,
  type IEpisodeOriginalTitlesRepository,
} from '@/modules/ingestion/domain/repositories/episode-original-titles.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { EpisodeAlignmentService, type PendingAlignment } from './episode-alignment.service';
import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

export interface MergedMedia {
  media: NormalizedMedia;
  alignment: PendingAlignment | null;
  tmdbSeasons: PairedTmdbSeasons | null;
}

interface MergedSeasons extends TailedSeasons {
  alignment: PendingAlignment | null;
  english: EpisodesBySeason;
  tmdbSeasons: PairedTmdbSeasons | null;
}

const NOTHING_MERGED: Omit<MergedSeasons, 'seasons'> = {
  appended: 0,
  alignment: null,
  english: new Map(),
  tmdbSeasons: null,
};

@Injectable()
export class EpisodeMergeService {
  private readonly logger = new Logger(EpisodeMergeService.name);

  constructor(
    private readonly episodeAlignment: EpisodeAlignmentService,
    private readonly tmdbEpisodeSources: TmdbEpisodeSourcesService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    @Inject(EPISODE_ORIGINAL_TITLES_REPOSITORY)
    private readonly originalTitles: IEpisodeOriginalTitlesRepository,
  ) {}

  async merge(media: NormalizedMedia, type: MediaType): Promise<MergedMedia> {
    const seasons = media.details?.seasons;
    if (type !== MediaType.SHOW || !seasons?.length) {
      return { media, alignment: null, tmdbSeasons: null };
    }

    const nowMs = this.clock.now().getTime();
    const {
      seasons: withDetails,
      appended,
      alignment,
      english,
      tmdbSeasons,
    } = await this.withTmdbEpisodeDetails(
      media.externalIds.tmdbId,
      withSourceTitleLanguage(seasons, media.originalLanguage ?? null),
      nowMs,
    );
    const merged = fillSeasonAirDates(
      await this.attachOriginalTitles(media.externalIds.tmdbId, withDetails, nowMs, english),
    );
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
      tmdbSeasons,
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

  private async attachOriginalTitles(
    tmdbId: number,
    seasons: NormalizedSeason[],
    nowMs: number,
    fetched: EpisodesBySeason,
  ): Promise<NormalizedSeason[]> {
    if (!hasTmdbEpisodesWithoutOriginal(seasons)) return seasons;

    try {
      const stored = await this.originalTitles.findStoredOriginals(tmdbId);
      const withStored = withStoredOriginalTitles(seasons, stored);
      const missing = seasonsMissingOriginalTitles(withStored, stored, nowMs);
      if (missing.length === 0) return withStored;

      const unfetched = missing.filter((season) => !fetched.has(season));
      if (unfetched.length === 0) return withEnglishOriginalTitles(withStored, fetched);
      const english = await this.tmdbEpisodeSources.fetchEnglish(tmdbId, unfetched);
      if (english.failedSeasons.length > 0) {
        this.logger.warn({
          message: 'TMDB English episode names missing for some seasons',
          tmdbId,
          failedSeasons: english.failedSeasons,
        });
      }
      return withEnglishOriginalTitles(withStored, new Map([...fetched, ...english.episodes]));
    } catch (err) {
      this.logger.warn({
        message: 'TMDB English episode names failed',
        tmdbId,
        error: errorMessage(err),
      });
      return seasons;
    }
  }

  private async withTmdbEpisodeDetails(
    tmdbId: number,
    seasons: NormalizedSeason[],
    nowMs: number,
  ): Promise<MergedSeasons> {
    const ours = alignableTvMazeEpisodes(seasons);
    if (ours.length === 0) return { seasons, ...NOTHING_MERGED };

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
      return {
        ...tailed,
        alignment: resolved.pending,
        english: resolved.english,
        tmdbSeasons: {
          episodes: resolved.localized,
          pairs: resolved.records,
          failedSeasons: resolved.failedSeasons.filter((season) => !resolved.localized.has(season)),
        },
      };
    } catch (err) {
      this.logger.warn({
        message: 'TMDB episode details merge failed',
        tmdbId,
        error: errorMessage(err),
      });
      return { seasons, ...NOTHING_MERGED };
    }
  }
}
