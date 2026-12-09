import { type PersonCredit } from '../entities/person-credit';
import {
  type CatalogStatuses,
  type ImportableCredit,
  type NextAirings,
  type NotifiableTitle,
  type PersonWorkEvent,
  type WorkEventAuthor,
} from '../entities/person-work-event';
import { type PersonCreditKey } from '../utils/person-credit-key';

export interface OpenTitleCredit {
  person: WorkEventAuthor;
  credit: PersonCredit;
  firstSeenAt: Date;
}

export interface IPersonWorkEventRepository {
  findCatalogStatuses(titles: readonly PersonCreditKey[]): Promise<CatalogStatuses>;
  findNextAirings(titles: readonly PersonCreditKey[], from: Date): Promise<NextAirings>;
  insertEvents(events: readonly PersonWorkEvent[]): Promise<number>;
  findOpenCreditsOfTitle(title: PersonCreditKey): Promise<OpenTitleCredit[]>;
  findFollowedOpenCreditsOutsideCatalog(
    personId: string,
    firstSeenSince: Date,
  ): Promise<ImportableCredit[]>;
  findNotifiableTitles(personId: string, occurredSince: Date): Promise<NotifiableTitle[]>;
  hasNotifiableEvents(title: PersonCreditKey, occurredSince: Date): Promise<boolean>;
}

export const PERSON_WORK_EVENT_REPOSITORY = Symbol('PERSON_WORK_EVENT_REPOSITORY');
