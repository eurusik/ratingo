import { Inject, Injectable, Logger } from '@nestjs/common';

import { type Visitor } from '@/common/types/visitor.types';
import { errorMessage } from '@/common/utils/error.utils';
import { PERSON_SYNC_OUTCOME } from '@/modules/people/domain/constants/person-sync-outcome';
import { PERSON_ENRICHMENT_OUTCOME } from '@/modules/people/domain/constants/person-tmdb-budget.constants';
import { type Person } from '@/modules/people/domain/entities/person';
import { PersonSourceRateLimitedError } from '@/modules/people/domain/errors/person-source-rate-limited.error';
import {
  clientBudgetKeyOf,
  isClientBudgeted,
  isOverClientSyncBudget,
} from '@/modules/people/domain/policies/person-client-budget.policy';
import {
  planViewRefresh,
  VIEW_REFRESH,
} from '@/modules/people/domain/policies/person-refresh.policy';
import { pauseSecondsFor } from '@/modules/people/domain/policies/person-tmdb-budget.policy';
import {
  type IPersonClientSyncBudget,
  PERSON_CLIENT_SYNC_BUDGET_PORT,
} from '@/modules/people/domain/ports/person-client-sync-budget.port';
import {
  type IPersonEnrichmentMetrics,
  PERSON_ENRICHMENT_METRICS_PORT,
} from '@/modules/people/domain/ports/person-enrichment-metrics.port';
import { type IPersonEnrichmentPort } from '@/modules/people/domain/ports/person-enrichment.port';
import {
  type IPersonSyncQueuePort,
  PERSON_SYNC_QUEUE_PORT,
  PERSON_SYNC_REASON,
} from '@/modules/people/domain/ports/person-sync-queue.port';
import {
  type IPersonTmdbBudget,
  PERSON_TMDB_BUDGET_DECISION,
  PERSON_TMDB_BUDGET_PORT,
  type PersonTmdbBudgetDecision,
} from '@/modules/people/domain/ports/person-tmdb-budget.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';

import { PersonSyncService, type PersonSyncResult } from './person-sync.service';

type BudgetAnswer = PersonTmdbBudgetDecision | typeof PERSON_ENRICHMENT_OUTCOME.BUDGET_UNAVAILABLE;

@Injectable()
export class PersonEnrichmentService implements IPersonEnrichmentPort {
  private readonly logger = new Logger(PersonEnrichmentService.name);

  private readonly pendingEnrichments = new Map<number, Promise<Person>>();

  constructor(
    private readonly personSync: PersonSyncService,
    @Inject(PERSON_SYNC_QUEUE_PORT)
    private readonly syncQueue: IPersonSyncQueuePort,
    @Inject(PERSON_TMDB_BUDGET_PORT)
    private readonly tmdbBudget: IPersonTmdbBudget,
    @Inject(PERSON_ENRICHMENT_METRICS_PORT)
    private readonly metrics: IPersonEnrichmentMetrics,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    @Inject(PERSON_CLIENT_SYNC_BUDGET_PORT)
    private readonly clientBudget: IPersonClientSyncBudget,
  ) {}

  async refreshForView(person: Person, visitor: Visitor): Promise<Person> {
    switch (planViewRefresh(person, this.clock.now(), visitor.kind)) {
      case VIEW_REFRESH.INTERACTIVE:
        return this.enrichOnce(person, visitor);
      case VIEW_REFRESH.BACKGROUND:
        void this.enqueueBackgroundSync(person.tmdbId);
        return person;
      case VIEW_REFRESH.SKIPPED_FOR_BOT:
        this.metrics.record(PERSON_ENRICHMENT_OUTCOME.BOT_SKIPPED);
        return person;
      case VIEW_REFRESH.NONE:
        return person;
    }
  }

  private enrichOnce(stub: Person, visitor: Visitor): Promise<Person> {
    const pending = this.pendingEnrichments.get(stub.tmdbId);
    if (pending !== undefined) {
      return pending;
    }
    const enrichment = this.enrichWithinBudgets(stub, visitor).finally(() => {
      this.pendingEnrichments.delete(stub.tmdbId);
    });
    this.pendingEnrichments.set(stub.tmdbId, enrichment);
    return enrichment;
  }

  private async enrichWithinBudgets(stub: Person, visitor: Visitor): Promise<Person> {
    if (await this.isClientOverBudget(stub.tmdbId, visitor)) {
      this.metrics.record(PERSON_ENRICHMENT_OUTCOME.IP_OVER_BUDGET);
      this.logger.debug({ message: 'people.enrichment.client_over_budget', tmdbId: stub.tmdbId });
      return stub;
    }
    const budget = await this.takeBudget(stub.tmdbId);
    if (budget !== PERSON_TMDB_BUDGET_DECISION.GRANTED) {
      this.metrics.record(budget);
      this.logger.debug({ message: 'people.enrichment.not_tried', tmdbId: stub.tmdbId, budget });
      return stub;
    }
    return this.enrich(stub);
  }

  private async isClientOverBudget(tmdbId: number, { kind, clientIp }: Visitor): Promise<boolean> {
    if (clientIp === null || !isClientBudgeted(kind)) {
      return false;
    }
    try {
      return isOverClientSyncBudget(await this.clientBudget.take(clientBudgetKeyOf(clientIp)));
    } catch (error) {
      this.logger.warn({
        message: 'people.client_budget.unavailable',
        tmdbId,
        reason: errorMessage(error),
      });
      return false;
    }
  }

  private async takeBudget(tmdbId: number): Promise<BudgetAnswer> {
    try {
      return await this.tmdbBudget.tryTake();
    } catch (error) {
      this.logger.warn({
        message: 'people.tmdb_budget.unavailable',
        tmdbId,
        reason: errorMessage(error),
      });
      return PERSON_ENRICHMENT_OUTCOME.BUDGET_UNAVAILABLE;
    }
  }

  private async enrich(stub: Person): Promise<Person> {
    try {
      const result = await this.personSync.syncPerson(stub.tmdbId, PERSON_FETCH_MODE.INTERACTIVE);
      this.recordSyncOutcome(result.outcome);
      if (result.outcome === PERSON_SYNC_OUTCOME.SYNCED && result.ukrainianBiographyDeferred) {
        void this.enqueueBackgroundSync(stub.tmdbId);
      }
      return result.person ?? stub;
    } catch (error) {
      this.metrics.record(PERSON_ENRICHMENT_OUTCOME.FAILED);
      if (error instanceof PersonSourceRateLimitedError) {
        await this.pauseTmdb(stub.tmdbId, error.retryAfterMs);
        return stub;
      }
      this.logger.warn({
        message: 'people.enrichment.deferred',
        tmdbId: stub.tmdbId,
        reason: errorMessage(error),
      });
      void this.enqueueBackgroundSync(stub.tmdbId);
      return stub;
    }
  }

  private recordSyncOutcome(outcome: PersonSyncResult['outcome']): void {
    if (outcome === PERSON_SYNC_OUTCOME.SYNCED) {
      this.metrics.record(PERSON_ENRICHMENT_OUTCOME.SYNCED);
    } else if (outcome === PERSON_SYNC_OUTCOME.GONE) {
      this.metrics.record(PERSON_ENRICHMENT_OUTCOME.GONE);
    }
  }

  private async pauseTmdb(tmdbId: number, retryAfterMs: number | null): Promise<void> {
    const pauseSeconds = pauseSecondsFor(retryAfterMs);
    try {
      await this.tmdbBudget.pause(pauseSeconds);
      this.logger.warn({ message: 'people.enrichment.rate_limited', tmdbId, pauseSeconds });
    } catch (error) {
      this.logger.warn({
        message: 'people.tmdb_budget.pause_failed',
        tmdbId,
        pauseSeconds,
        reason: errorMessage(error),
      });
    }
  }

  private async enqueueBackgroundSync(tmdbId: number): Promise<void> {
    try {
      await this.syncQueue.enqueueSync(tmdbId, PERSON_SYNC_REASON.VIEWED);
    } catch (error) {
      this.logger.warn({
        message: 'people.refresh.enqueue_failed',
        tmdbId,
        reason: errorMessage(error),
      });
    }
  }
}
