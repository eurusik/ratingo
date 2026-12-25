import { Inject, Injectable, Logger } from '@nestjs/common';

import { MS_PER_HOUR, MS_PER_MINUTE } from '@/common/constants';
import { formatEpisodeKey } from '@/modules/ingestion/domain/interfaces/show-sync-diff.interface';
import {
  AIRING_EPISODES_REPOSITORY,
  type AiringEpisode,
  type IAiringEpisodesRepository,
} from '@/modules/ingestion/domain/repositories/airing-episodes.repository.interface';
import {
  RELEASE_SIGNALS_EPISODE_LIMIT,
  RELEASE_SIGNALS_WINDOW_HOURS,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { TRAKT_RATINGS_PORT, type TraktRatingsPort } from '@/modules/trakt/public';
import {
  type IUserSubscriptionRepository,
  USER_SUBSCRIPTION_REPOSITORY,
} from '@/modules/user-actions/public';

@Injectable()
export class ReleaseSignalsPipeline {
  private readonly logger = new Logger(ReleaseSignalsPipeline.name);

  constructor(
    @Inject(USER_SUBSCRIPTION_REPOSITORY)
    private readonly subscriptions: IUserSubscriptionRepository,
    @Inject(AIRING_EPISODES_REPOSITORY)
    private readonly airingEpisodes: IAiringEpisodesRepository,
    @Inject(TRAKT_RATINGS_PORT)
    private readonly trakt: TraktRatingsPort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async sample(): Promise<void> {
    const nowMs = this.clock.now().getTime();
    const windowMs = RELEASE_SIGNALS_WINDOW_HOURS * MS_PER_HOUR;
    const episodes = await this.airingEpisodes.findFirstOfEachRelease({
      tmdbIds: await this.subscriptions.findTrackedShowTmdbIds(),
      from: new Date(nowMs - windowMs),
      to: new Date(nowMs + windowMs),
      limit: RELEASE_SIGNALS_EPISODE_LIMIT,
    });

    let sampled = 0;
    for (const episode of episodes) {
      if (await this.sampleEpisode(episode)) sampled++;
    }

    this.logger.log({
      message: 'release_signals.finished',
      sampled,
      failed: episodes.length - sampled,
      isLimitReached: episodes.length === RELEASE_SIGNALS_EPISODE_LIMIT,
    });
  }

  private async sampleEpisode(airing: AiringEpisode): Promise<boolean> {
    const { tmdbId, season, episode, airDate, airDateDayOnly } = airing;
    const subject = { tmdbId, episodeKey: formatEpisodeKey(season, episode) };
    const activity = await this.trakt.getEpisodeActivity({ showTmdbId: tmdbId, season, episode });

    if (!activity) {
      this.logger.warn({
        message: 'release_signals.sample_failed',
        ...subject,
        reason: 'trakt_activity_unavailable',
      });
      return false;
    }

    const sinceAirDateMs = this.clock.now().getTime() - airDate.getTime();
    this.logger.log({
      message: 'release_signals.sampled',
      ...subject,
      airDate: airDate.toISOString(),
      airDateDayOnly,
      minutesSinceAirDate: Math.round(sinceAirDateMs / MS_PER_MINUTE),
      ...activity,
    });
    return true;
  }
}
