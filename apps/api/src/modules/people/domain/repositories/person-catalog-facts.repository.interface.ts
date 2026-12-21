import {
  type CatalogTitleFacts,
  type LibraryTitleFacts,
} from '../types/person-catalog-facts.types';
import { type PersonCreditKey } from '../utils/person-credit-key';

export interface IPersonCatalogFactsRepository {
  findTitles(keys: readonly PersonCreditKey[]): Promise<Map<string, CatalogTitleFacts>>;
  findLibraryTitles(
    keys: readonly PersonCreditKey[],
    userId: string,
  ): Promise<Map<string, LibraryTitleFacts>>;
}

export const PERSON_CATALOG_FACTS_REPOSITORY = Symbol('PERSON_CATALOG_FACTS_REPOSITORY');
