import { Inject, Injectable, Logger } from '@nestjs/common';

import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/common/constants';
import {
  AIRING_EPISODES_REPOSITORY,
  type AiringEpisode,
  type IAiringEpisodesRepository,
  type ReleaseSample,
} from '@/modules/ingestion/domain/repositories/airing-episodes.repository.interface';
import {
  RELEASE_SAMPLES_RETENTION_DAYS,
  RELEASE_SIGNALS_EPISODE_LIMIT,
  RELEASE_SIGNALS_RUN_BUDGET_MINUTES,
  RELEASE_SIGNALS_WINDOW_HOURS,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { TRAKT_RATINGS_PORT, type TraktRatingsPort } from '@/modules/trakt/public';
import {
  type IUserSubscriptionRepository,
  USER_SUBSCRIPTION_REPOSITORY,
} from '@/modules/user-actions/public';

function closestToAirDate(episodes: AiringEpisode[], nowMs: number): AiringEpisode[] {
  const distanceMs = ({ airDate }: AiringEpisode) => Math.abs(airDate.getTime() - nowMs);
  return [...episodes].sort((a, b) => distanceMs(a) - distanceMs(b));
}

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
    await this.airingEpisodes.deleteReleaseSamplesBefore(
      new Date(nowMs - RELEASE_SAMPLES_RETENTION_DAYS * MS_PER_DAY),
    );

    const windowMs = RELEASE_SIGNALS_WINDOW_HOURS * MS_PER_HOUR;
    const airing = await this.airingEpisodes.findFirstOfEachRelease({
      tmdbIds: await this.subscriptions.findTrackedShowTmdbIds(),
      from: new Date(nowMs - windowMs),
      to: new Date(nowMs + windowMs),
    });
    const episodes = closestToAirDate(airing, nowMs).slice(0, RELEASE_SIGNALS_EPISODE_LIMIT);
    const deadlineMs = nowMs + RELEASE_SIGNALS_RUN_BUDGET_MINUTES * MS_PER_MINUTE;

    const samples: ReleaseSample[] = [];
    let failed = 0;
    for (const episode of episodes) {
      if (this.clock.now().getTime() >= deadlineMs) break;
      const sample = await this.sampleEpisode(episode);
      if (sample) samples.push(sample);
      else failed++;
    }
    await this.airingEpisodes.saveReleaseSamples(samples);

    this.logger.log({
      message: 'release_signals.finished',
      sampled: samples.length,
      failed,
      skipped: airing.length - samples.length - failed,
    });
  }

  private async sampleEpisode(airing: AiringEpisode): Promise<ReleaseSample | null> {
    const { id, tmdbId, season, episode, airDate, airDateDayOnly } = airing;
    const activity = await this.trakt.getEpisodeActivity({ showTmdbId: tmdbId, season, episode });
    if (!activity) return null;

    return { episodeId: id, sampledAt: this.clock.now(), airDate, airDateDayOnly, ...activity };
  }
}
