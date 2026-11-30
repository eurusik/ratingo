import { Module, type Provider } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import traktConfig from '@/config/trakt.config';

import { TRAKT_LISTS_PORT } from './domain/ports/trakt-lists.port';
import { TRAKT_RATE_LIMIT_PORT } from './domain/ports/trakt-rate-limit.port';
import { TRAKT_RATINGS_PORT } from './domain/ports/trakt-ratings.port';
import {
  DisabledTraktListsAdapter,
  DisabledTraktRatingsAdapter,
} from './infrastructure/adapters/disabled-trakt.adapter';
import { SharedTraktRateLimitAdapter } from './infrastructure/adapters/shared-trakt-rate-limit.adapter';
import { TraktListsAdapter } from './infrastructure/adapters/trakt-lists.adapter';
import { TraktRatingsAdapter } from './infrastructure/adapters/trakt-ratings.adapter';

type TraktConfig = ConfigType<typeof traktConfig>;

const hasClientId = (config: TraktConfig): boolean => Boolean(config.clientId?.trim());

const traktRatingsProvider: Provider = {
  provide: TRAKT_RATINGS_PORT,
  inject: [traktConfig.KEY, EventEmitter2],
  useFactory: (config: TraktConfig, eventEmitter: EventEmitter2) =>
    hasClientId(config)
      ? new TraktRatingsAdapter(config, eventEmitter)
      : new DisabledTraktRatingsAdapter(),
};

const traktListsProvider: Provider = {
  provide: TRAKT_LISTS_PORT,
  inject: [traktConfig.KEY, EventEmitter2],
  useFactory: (config: TraktConfig, eventEmitter: EventEmitter2) =>
    hasClientId(config)
      ? new TraktListsAdapter(config, eventEmitter)
      : new DisabledTraktListsAdapter(),
};

/**
 * Leaf module for the Trakt external API.
 * Provides ratings and trending-lists ports — no dependencies on other feature modules.
 */
@Module({
  imports: [ConfigModule.forFeature(traktConfig)],
  providers: [
    traktRatingsProvider,
    traktListsProvider,
    {
      provide: TRAKT_RATE_LIMIT_PORT,
      useClass: SharedTraktRateLimitAdapter,
    },
  ],
  exports: [TRAKT_RATINGS_PORT, TRAKT_LISTS_PORT, TRAKT_RATE_LIMIT_PORT],
})
export class TraktModule {}
