import { Injectable, Logger } from '@nestjs/common';

import { withDbError } from '@/common/utils/db-error.utils';
import { type IPersonCatalogFactsRepository } from '@/modules/people/domain/repositories/person-catalog-facts.repository.interface';
import {
  type CatalogTitleFacts,
  type LibraryTitleFacts,
} from '@/modules/people/domain/types/person-catalog-facts.types';
import { type PersonCreditKey } from '@/modules/people/domain/utils/person-credit-key';

import { PersonCatalogFactsQuery } from '../queries/person-catalog-facts.query';

@Injectable()
export class DrizzlePersonCatalogFactsRepository implements IPersonCatalogFactsRepository {
  private readonly logger = new Logger(DrizzlePersonCatalogFactsRepository.name);

  constructor(private readonly query: PersonCatalogFactsQuery) {}

  findTitles(keys: readonly PersonCreditKey[]): Promise<Map<string, CatalogTitleFacts>> {
    return withDbError(
      'find catalog titles of person credits',
      this.logger,
      () => this.query.findTitles(keys),
      { titles: keys.length },
    );
  }

  findLibraryTitles(
    keys: readonly PersonCreditKey[],
    userId: string,
  ): Promise<Map<string, LibraryTitleFacts>> {
    return withDbError(
      'find library titles of person credits',
      this.logger,
      () => this.query.findLibraryTitles(keys, userId),
      { titles: keys.length },
    );
  }
}
