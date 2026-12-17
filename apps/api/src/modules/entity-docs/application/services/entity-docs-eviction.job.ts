import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { CronJob } from 'cron';

import { errorMessage } from '@/common/utils/error.utils';
import entityDocsConfig from '@/config/entity-docs.config';
import { EntityDocsEvictionService } from '@/modules/entity-docs/application/services/entity-docs-eviction.service';
import { ENTITY_DOCS_EVICTION_CRON } from '@/modules/entity-docs/domain/constants/entity-doc.constants';

@Injectable()
export class EntityDocsEvictionJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EntityDocsEvictionJob.name);

  private job: CronJob | null = null;

  private running: Promise<void> = Promise.resolve();

  constructor(
    private readonly eviction: EntityDocsEvictionService,
    @Inject(entityDocsConfig.KEY)
    private readonly config: ConfigType<typeof entityDocsConfig>,
  ) {}

  onModuleInit(): void {
    if (this.config.budgetBytes === null) {
      return;
    }
    this.job = CronJob.from({
      cronTime: ENTITY_DOCS_EVICTION_CRON,
      onTick: () => {
        this.running = this.evict();
        return this.running;
      },
      start: true,
      runOnInit: true,
      waitForCompletion: true,
      timeZone: 'UTC',
    });
  }

  isScheduled(): boolean {
    return this.job?.isActive ?? false;
  }

  async onModuleDestroy(): Promise<void> {
    await this.job?.stop();
    await this.running;
  }

  async evict(): Promise<void> {
    try {
      await this.eviction.evictToBudget();
    } catch (error) {
      this.logger.error(
        { message: 'entity_docs.eviction.failed', reason: errorMessage(error) },
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
