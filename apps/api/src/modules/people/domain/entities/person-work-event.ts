import { type MediaType } from '@/common/enums/media-type.enum';

import { type CreditGroup } from '../constants/credit-group';
import { type WorkEventKind } from '../constants/work-event-kind';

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
