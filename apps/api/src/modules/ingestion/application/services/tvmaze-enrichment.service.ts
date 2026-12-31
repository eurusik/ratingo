import { Inject, Injectable, Logger } from '@nestjs/common';

import { alignableScheduledEpisodes } from '@/modules/ingestion/domain/alignable-episodes';
import {
  SPECIALS_SEASON_NUMBER,
  TVMAZE_NAME_MATCH_YEAR_TOLERANCE,
} from '@/modules/ingestion/domain/constants/episode-details.constants';
import { SeasonLayout } from '@/modules/ingestion/domain/constants/season-layout.constants';
import { type EpisodesBySeason } from '@/modules/ingestion/domain/models/episode-sources.model';
import {
  type NormalizedMedia,
  type NormalizedSeason,
  type NormalizedEpisode,
} from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  type SeasonPlan,
  type SeasonSources,
} from '@/modules/ingestion/domain/models/season-layout.model';
import { type TvMazeShowLookup } from '@/modules/ingestion/domain/models/tvmaze-show-lookup.model';
import {
  EPISODE_SCHEDULE_PORT,
  type EpisodeSchedulePort,
  type ScheduledEpisode,
} from '@/modules/ingestion/domain/ports/episode-schedule.port';
import { seasonEpisodeCount } from '@/modules/ingestion/domain/season-episode-count';
import { uniqueScheduledEpisodes } from '@/modules/ingestion/domain/unique-scheduled-episodes';

import { type ResolvedSeasonPlan, SeasonLayoutService } from './season-layout.service';

const SEASON_SKIP_REASON = {
  NOT_IN_TMDB: 'not_in_tmdb',
  YEAR_MISMATCH: 'year_mismatch',
} as const;

type SeasonSkipReason = (typeof SEASON_SKIP_REASON)[keyof typeof SEASON_SKIP_REASON];

/**
 * Enriches show metadata with TVMaze episode data.
 *
 * TVMaze provides more accurate air dates and episode info than TMDB.
 * Merges TVMaze episodes with TMDB season metadata, preserving TMDB
 * posters/overviews while using TVMaze as "time authority".
 */
@Injectable()
export class TvMazeEnrichmentService {
  private readonly logger = new Logger(TvMazeEnrichmentService.name);

  constructor(
    @Inject(EPISODE_SCHEDULE_PORT)
    private readonly episodeSchedule: EpisodeSchedulePort,
    private readonly seasonLayout: SeasonLayoutService,
  ) {}

  /**
   * Enriches show with TVMaze episode data.
   * Tries IMDb ID lookup first, then falls back to name search.
   *
   * @param media - Show to enrich
   * @returns Enriched media with merged seasons and nextAirDate
   */
  async enrich(media: NormalizedMedia): Promise<NormalizedMedia> {
    const { episodes, duplicates } = uniqueScheduledEpisodes(await this.fetchEpisodes(media));
    if (episodes.length === 0) return media;
    if (duplicates.length > 0) {
      this.logger.warn({
        message: 'TVMaze returned duplicate episodes',
        tmdbId: media.externalIds.tmdbId,
        duplicates,
      });
    }

    const contested = this.contestedSeasons(episodes, media.details?.seasons);
    const { plan, renumbered, tmdbEpisodes } = await this.seasonPlanOf(media, episodes, contested);
    const { seasons: mergedSeasons, acceptedEpisodes } = this.mergeSeasons(
      episodes,
      this.withPlannedEpisodes(media.details?.seasons ?? [], plan, tmdbEpisodes),
      this.showStatusOf(media),
      plan,
    );
    this.logSeasonPlan(media, contested, plan);
    if (acceptedEpisodes.length === 0) return media;

    const nextAirDate = this.findNextAirDate(acceptedEpisodes);
    const lastAirDate = this.findLastAirDate(acceptedEpisodes);

    const tvmazeTotalEpisodes = mergedSeasons
      .filter((s) => s.number > 0)
      .reduce((sum, s) => sum + (s.episodeCount ?? 0), 0);

    return {
      ...media,
      details: {
        ...media.details,
        seasons: mergedSeasons,
        renumberedEpisodes: renumbered,
        totalSeasons:
          plan.layout === SeasonLayout.TVMAZE
            ? mergedSeasons.filter(({ number }) => number > SPECIALS_SEASON_NUMBER).length
            : media.details?.totalSeasons,
        totalEpisodes: tvmazeTotalEpisodes > 0 ? tvmazeTotalEpisodes : media.details?.totalEpisodes,
        // Episodes were fetched successfully, so a missing future episode means "no next
        // episode": write explicit null (pickDefined keeps null, drops undefined) so a stale
        // past nextAirDate gets cleared. A TMDB value is kept only while still in the future.
        nextAirDate: nextAirDate ?? this.futureOrNull(media.details?.nextAirDate),
        // TVMaze overrides TMDB's lastAirDate as TVMaze is "time authority"
        lastAirDate: lastAirDate ?? media.details?.lastAirDate,
      },
    };
  }

  async findEpisodes(show: TvMazeShowLookup): Promise<ScheduledEpisode[]> {
    if (show.imdbId) {
      const episodes = await this.episodeSchedule.getEpisodesByImdbId(show.imdbId);
      if (episodes.length > 0) return episodes;
    }

    const names = [show.sourceOriginalTitle, show.originalTitle, show.title];
    const namesToTry = [...new Set(names.filter((name): name is string => !!name))];

    for (const name of namesToTry) {
      const episodes = await this.episodeSchedule.getEpisodesByShowName(name);
      if (episodes.length === 0) continue;
      if (!this.isNameMatchVerified(name, show, episodes)) continue;

      this.logger.log(
        `TVMaze name search fallback matched "${name}" (year=${this.earliestAirDate(episodes)?.getFullYear()}, imdbId=${show.imdbId ?? 'none'})`,
      );
      return episodes;
    }

    return [];
  }

  private fetchEpisodes(media: NormalizedMedia): Promise<ScheduledEpisode[]> {
    return this.findEpisodes({
      imdbId: media.externalIds.imdbId ?? null,
      title: media.title,
      originalTitle: media.originalTitle ?? null,
      releaseDate: media.releaseDate ?? null,
    });
  }

  private isNameMatchVerified(
    name: string,
    show: TvMazeShowLookup,
    episodes: ScheduledEpisode[],
  ): boolean {
    const tmdbYear = show.releaseDate?.getFullYear();
    const tvmazeYear = this.earliestAirDate(episodes)?.getFullYear();

    const rejectionReason = this.nameMatchRejectionReason(tmdbYear, tvmazeYear);
    if (!rejectionReason) return true;

    this.logger.log(
      `TVMaze name match rejected: ${rejectionReason} tmdb=${tmdbYear ?? 'none'} tvmaze=${tvmazeYear ?? 'none'} for "${name}" (imdbId=${show.imdbId ?? 'none'})`,
    );
    return false;
  }

  private nameMatchRejectionReason(tmdbYear?: number, tvmazeYear?: number): string | null {
    if (!tmdbYear || !tvmazeYear) return 'cannot verify year';
    if (this.isYearMismatch(tmdbYear, tvmazeYear)) return 'year mismatch';
    return null;
  }

  private showStatusOf(media: NormalizedMedia): string | null {
    return media.details?.status ?? media.status ?? null;
  }

  private async seasonPlanOf(
    media: NormalizedMedia,
    episodes: readonly ScheduledEpisode[],
    contested: ReadonlyMap<number, SeasonSkipReason>,
  ): Promise<ResolvedSeasonPlan> {
    const sources: SeasonSources = {
      tvMaze: alignableScheduledEpisodes(episodes),
      tmdbSeasons: (media.details?.seasons ?? [])
        .map(({ number }) => number)
        .filter((number) => number > SPECIALS_SEASON_NUMBER),
      contestedSeasons: [...contested.keys()].filter((number) => number > SPECIALS_SEASON_NUMBER),
      showStatus: this.showStatusOf(media),
    };
    return this.seasonLayout.resolve(media.externalIds.tmdbId, sources);
  }

  private withPlannedEpisodes(
    tmdbSeasons: readonly NormalizedSeason[],
    plan: SeasonPlan,
    tmdbEpisodes: EpisodesBySeason,
  ): NormalizedSeason[] {
    return tmdbSeasons.map((season) => {
      const episodes = plan.tmdbSeasons.includes(season.number)
        ? tmdbEpisodes.get(season.number)
        : undefined;
      return episodes?.length
        ? { ...season, episodes: [...episodes], episodeCount: episodes.length }
        : season;
    });
  }

  private mergeSeasons(
    scheduledEpisodes: readonly ScheduledEpisode[],
    tmdbSeasons: readonly NormalizedSeason[],
    showStatus: string | null,
    plan: SeasonPlan,
  ): { seasons: NormalizedSeason[]; acceptedEpisodes: NormalizedEpisode[] } {
    const tvMazeSeasons = this.bySeason(scheduledEpisodes);
    const tmdbSeasonMap = new Map(tmdbSeasons.map((season) => [season.number, season]));
    const latestSeasonNumber = Math.max(...tvMazeSeasons.keys());

    const fromTvMaze = plan.tvMazeSeasons.map((number): NormalizedSeason => {
      const episodes = (tvMazeSeasons.get(number) ?? []).map(
        ({ seasonNumber: _seasonNumber, ...episode }) => episode,
      );
      const tmdbSeason = plan.seasonsStartingAlike.includes(number)
        ? tmdbSeasonMap.get(number)
        : undefined;
      return {
        number,
        tmdbId: tmdbSeason?.tmdbId,
        name: tmdbSeason?.name,
        overview: tmdbSeason?.overview,
        posterPath: tmdbSeason?.posterPath,
        airDate: tmdbSeason?.airDate,
        episodeCount: seasonEpisodeCount({
          listedEpisodes: episodes.length,
          announcedEpisodes:
            plan.layout === SeasonLayout.TVMAZE ? undefined : tmdbSeason?.episodeCount,
          showStatus,
          isLatestSeason: number === latestSeasonNumber,
        }),
        episodes,
      };
    });
    const fromTmdb = tmdbSeasons.filter(
      ({ number }) => number <= SPECIALS_SEASON_NUMBER || plan.tmdbSeasons.includes(number),
    );
    return {
      seasons: [...fromTvMaze, ...fromTmdb].sort((a, b) => a.number - b.number),
      acceptedEpisodes: [
        ...fromTvMaze,
        ...fromTmdb.filter(({ number }) => number > SPECIALS_SEASON_NUMBER),
      ].flatMap(({ episodes }) => episodes),
    };
  }

  private bySeason(episodes: readonly ScheduledEpisode[]): Map<number, ScheduledEpisode[]> {
    const seasons = new Map<number, ScheduledEpisode[]>();
    for (const episode of episodes) {
      const season = seasons.get(episode.seasonNumber);
      if (season) season.push(episode);
      else seasons.set(episode.seasonNumber, [episode]);
    }
    return seasons;
  }

  private contestedSeasons(
    episodes: readonly ScheduledEpisode[],
    tmdbSeasons: readonly NormalizedSeason[] | undefined,
  ): Map<number, SeasonSkipReason> {
    const contested = new Map<number, SeasonSkipReason>();
    if (!tmdbSeasons?.length) return contested;

    const tmdbSeasonMap = new Map(tmdbSeasons.map((season) => [season.number, season]));
    for (const [number, seasonEpisodes] of this.bySeason(episodes)) {
      const tmdbSeason = tmdbSeasonMap.get(number);
      if (!tmdbSeason) {
        contested.set(number, SEASON_SKIP_REASON.NOT_IN_TMDB);
        continue;
      }
      const tmdbYear = tmdbSeason.airDate?.getFullYear();
      const tvmazeYear = this.earliestAirDate(seasonEpisodes)?.getFullYear();
      if (tmdbYear && tvmazeYear && this.isYearMismatch(tmdbYear, tvmazeYear)) {
        contested.set(number, SEASON_SKIP_REASON.YEAR_MISMATCH);
      }
    }
    return contested;
  }

  private logSeasonPlan(
    media: NormalizedMedia,
    contested: ReadonlyMap<number, SeasonSkipReason>,
    plan: SeasonPlan,
  ): void {
    const skipped = [...contested].filter(([number]) => !plan.tvMazeSeasons.includes(number));
    const { tmdbId } = media.externalIds;
    if (skipped.length === 0) {
      if (plan.layout === SeasonLayout.TVMAZE) {
        this.logger.log({
          message: 'TVMaze season layout used',
          tmdbId,
          seasons: plan.tvMazeSeasons.length,
        });
      }
      return;
    }

    const numbersOf = (wanted: SeasonSkipReason): number[] =>
      skipped.filter(([, reason]) => reason === wanted).map(([number]) => number);
    const notInTmdb = numbersOf(SEASON_SKIP_REASON.NOT_IN_TMDB);
    const yearMismatch = numbersOf(SEASON_SKIP_REASON.YEAR_MISMATCH);
    this.logger.log({
      message: `TVMaze seasons skipped for ${media.externalIds.imdbId ?? media.title}`,
      tmdbId,
      layout: plan.layout,
      skippedSeasons: skipped.length,
      notInTmdb: notInTmdb.length,
      yearMismatch: yearMismatch.length,
      skippedSeasonNumbers: [...notInTmdb, ...yearMismatch].join(','),
    });
  }

  private isYearMismatch(tmdbYear: number, tvmazeYear: number): boolean {
    return Math.abs(tmdbYear - tvmazeYear) > TVMAZE_NAME_MATCH_YEAR_TOLERANCE;
  }

  private earliestAirDate(episodes: NormalizedEpisode[]): Date | null {
    return episodes.reduce<Date | null>(
      (earliest, e) => (e.airDate && (!earliest || e.airDate < earliest) ? e.airDate : earliest),
      null,
    );
  }

  /** Returns the date only if it is still in the future, otherwise null. */
  private futureOrNull(date?: Date | null): Date | null {
    return date && date > new Date() ? date : null;
  }

  /** Finds next air date from future episodes. */
  private findNextAirDate(episodes: NormalizedEpisode[]): Date | null {
    const now = new Date();
    const future = episodes.filter((e) => e.airDate && e.airDate > now);

    return future.length > 0
      ? future.reduce((earliest, e) =>
          e.airDate!.getTime() < earliest.airDate!.getTime() ? e : earliest,
        ).airDate!
      : null;
  }

  /** Finds last air date from already-aired episodes. */
  private findLastAirDate(episodes: NormalizedEpisode[]): Date | null {
    const now = new Date();
    const aired = episodes.filter((e) => e.airDate && e.airDate <= now);

    return aired.length > 0
      ? aired.reduce((latest, e) => (e.airDate!.getTime() > latest.airDate!.getTime() ? e : latest))
          .airDate!
      : null;
  }
}
