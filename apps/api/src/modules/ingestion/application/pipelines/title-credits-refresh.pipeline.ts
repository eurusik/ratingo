import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { type IMediaCreditsRepository, MEDIA_CREDITS_REPOSITORY } from '@/modules/catalog/public';
import { TitleCreditsRefreshedEvent } from '@/modules/ingestion/domain/events/title-credits-refreshed.event';
import {
  type ITitleCreditsSourcePort,
  TITLE_CREDITS_SOURCE_PORT,
} from '@/modules/ingestion/domain/ports/title-credits-source.port';
import {
  type ITitleCreditsRefreshRepository,
  TITLE_CREDITS_REFRESH_REPOSITORY,
} from '@/modules/ingestion/domain/repositories/title-credits-refresh.repository.interface';
import {
  decideFetchedCredits,
  planTitleCreditsRefresh,
  type TitleCreditsRefreshResult,
} from '@/modules/ingestion/domain/title-credits-refresh';

@Injectable()
export class TitleCreditsRefreshPipeline {
  constructor(
    @Inject(TITLE_CREDITS_REFRESH_REPOSITORY)
    private readonly titles: ITitleCreditsRefreshRepository,
    @Inject(MEDIA_CREDITS_REPOSITORY)
    private readonly mediaCredits: IMediaCreditsRepository,
    @Inject(TITLE_CREDITS_SOURCE_PORT)
    private readonly creditsSource: ITitleCreditsSourcePort,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async refresh(mediaItemId: string): Promise<TitleCreditsRefreshResult> {
    const plan = planTitleCreditsRefresh(await this.titles.findTarget(mediaItemId));
    if (!plan.fetch) {
      return plan.result;
    }
    const decision = decideFetchedCredits(
      await this.creditsSource.getFullCredits(plan.target.tmdbId, plan.target.type),
    );
    if (decision.store) {
      await this.mediaCredits.store(mediaItemId, decision.credits);
      await this.eventEmitter.emitAsync(
        TitleCreditsRefreshedEvent.eventName,
        new TitleCreditsRefreshedEvent(mediaItemId),
      );
    }
    return decision.result;
  }
}
