import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { type ITitleCreditsRefreshStore, MEDIA_CREDITS_REPOSITORY } from '@/modules/catalog/public';
import { TitleCreditsRefreshedEvent } from '@/modules/ingestion/domain/events/title-credits-refreshed.event';
import {
  type ITitleCreditsSourcePort,
  TITLE_CREDITS_SOURCE_PORT,
} from '@/modules/ingestion/domain/ports/title-credits-source.port';
import {
  decideFetchedCredits,
  planTitleCreditsRefresh,
  type TitleCreditsRefreshResult,
} from '@/modules/ingestion/domain/title-credits-refresh';

@Injectable()
export class TitleCreditsRefreshPipeline {
  constructor(
    @Inject(MEDIA_CREDITS_REPOSITORY)
    private readonly titleCredits: ITitleCreditsRefreshStore,
    @Inject(TITLE_CREDITS_SOURCE_PORT)
    private readonly creditsSource: ITitleCreditsSourcePort,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async refresh(mediaItemId: string): Promise<TitleCreditsRefreshResult> {
    const plan = planTitleCreditsRefresh(await this.titleCredits.findRefreshTarget(mediaItemId));
    if (!plan.fetch) {
      return plan.result;
    }
    const decision = decideFetchedCredits(
      await this.creditsSource.getFullCredits(plan.target.tmdbId, plan.target.type),
    );
    if (decision.store) {
      await this.titleCredits.store(mediaItemId, decision.credits);
      await this.eventEmitter.emitAsync(
        TitleCreditsRefreshedEvent.eventName,
        new TitleCreditsRefreshedEvent(mediaItemId),
      );
    }
    return decision.result;
  }
}
