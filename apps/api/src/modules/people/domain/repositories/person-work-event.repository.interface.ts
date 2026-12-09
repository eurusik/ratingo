import { type PersonCredit } from '../entities/person-credit';
import { type PersonWorkEvent } from '../entities/person-work-event';
import { type CatalogStatuses, type WorkEventAuthor } from '../policies/work-event.policy';
import { type PersonCreditKey } from '../utils/person-credit-key';

export interface OpenTitleCredit {
  person: WorkEventAuthor;
  credit: PersonCredit;
}

export type NotifiableTitle = PersonCreditKey & { inCatalog: boolean };

export interface IPersonWorkEventRepository {
  findCatalogStatuses(titles: readonly PersonCreditKey[]): Promise<CatalogStatuses>;
  insertEvents(events: readonly PersonWorkEvent[]): Promise<number>;
  findOpenCreditsOfTitle(title: PersonCreditKey): Promise<OpenTitleCredit[]>;
  findFollowedOpenCreditsOutsideCatalog(personId: string): Promise<PersonCredit[]>;
  findNotifiableTitles(personId: string): Promise<NotifiableTitle[]>;
  hasNotifiableEvents(title: PersonCreditKey): Promise<boolean>;
}

export const PERSON_WORK_EVENT_REPOSITORY = Symbol('PERSON_WORK_EVENT_REPOSITORY');
