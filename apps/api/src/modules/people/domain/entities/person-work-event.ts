import { type MediaType } from '@/common/enums/media-type.enum';

import { type CatalogPresence } from '../constants/catalog-presence';
import { type CreditGroup } from '../constants/credit-group';
import { type WorkEventKind } from '../constants/work-event-kind';
import { type PersonCreditKey } from '../utils/person-credit-key';

import { type PersonCredit } from './person-credit';

export interface PersonWorkEvent {
  personId: string;
  mediaType: MediaType;
  titleTmdbId: number;
  kind: WorkEventKind;
  dedupeKey: string;
  creditGroups: CreditGroup[];
  jobs: string[];
  character: string | null;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  titleStatus: string | null;
  occurredAt: Date;
}

export interface WorkEventAuthor {
  id: string;
  isAdult: boolean;
}

export type CatalogStatuses = ReadonlyMap<string, string | null>;

export type NextAirings = ReadonlyMap<string, string>;

export interface TitleCatalogFacts {
  statuses: CatalogStatuses;
  nextAirings: NextAirings;
}

export interface NotifiableTitle extends PersonCreditKey {
  catalogPresence: CatalogPresence;
  lastOccurredAt: Date;
}

export interface ImportableCredit {
  credit: PersonCredit;
  firstSeenAt: Date;
  catalogPresence: CatalogPresence;
}
