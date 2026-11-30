import { Module, type Provider } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import traktConfig, { isTraktConfigured } from '@/config/trakt.config';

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

type LiveTraktAdapter = new (config: TraktConfig, eventEmitter: EventEmitter2) => object;

const traktPort = (
  token: symbol,
  Live: LiveTraktAdapter,
  Disabled: new () => object,
): Provider => ({
  provide: token,
  inject: [traktConfig.KEY, EventEmitter2],
  useFactory: (config: TraktConfig, eventEmitter: EventEmitter2) =>
    isTraktConfigured(config) ? new Live(config, eventEmitter) : new Disabled(),
});

/**
 * Leaf module for the Trakt external API.
 * Provides ratings and trending-lists ports — no dependencies on other feature modules.
 */
@Module({
  imports: [ConfigModule.forFeature(traktConfig)],
  providers: [
    traktPort(TRAKT_RATINGS_PORT, TraktRatingsAdapter, DisabledTraktRatingsAdapter),
    traktPort(TRAKT_LISTS_PORT, TraktListsAdapter, DisabledTraktListsAdapter),
    {
      provide: TRAKT_RATE_LIMIT_PORT,
      useClass: SharedTraktRateLimitAdapter,
    },
  ],
  exports: [TRAKT_RATINGS_PORT, TRAKT_LISTS_PORT, TRAKT_RATE_LIMIT_PORT],
})
export class TraktModule {}
