import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import entityDocsConfig from '@/config/entity-docs.config';
import { type EntityDocsEviction } from '@/modules/entity-docs/domain/entities/entity-doc';
import {
  DOCUMENT_STORE,
  type IDocumentStore,
} from '@/modules/entity-docs/domain/ports/document-store.port';

@Injectable()
export class EntityDocsEvictionService {
  private readonly logger = new Logger(EntityDocsEvictionService.name);

  constructor(
    @Inject(DOCUMENT_STORE)
    private readonly store: IDocumentStore,
    @Inject(entityDocsConfig.KEY)
    private readonly config: ConfigType<typeof entityDocsConfig>,
  ) {}

  async evictToBudget(): Promise<EntityDocsEviction | null> {
    const { budgetBytes, profile } = this.config;
    if (budgetBytes === null) {
      this.logger.debug({ message: 'entity_docs.eviction.no_budget', profile });
      return null;
    }
    const eviction = await this.store.evictToBudget(budgetBytes);
    this.logger.log({ message: 'entity_docs.eviction.finished', budgetBytes, ...eviction });
    return eviction;
  }
}
