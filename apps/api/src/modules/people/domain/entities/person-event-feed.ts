import { type MediaType } from '@/common/enums/media-type.enum';

import { type CreditGroup } from '../constants/credit-group';
import { type WorkEventKind } from '../constants/work-event-kind';

export interface EventFeedMedia {
  id: string;
  slug: string;
}

export interface EventFeedCandidate {
  personTmdbId: number;
  personName: string;
  personProfilePath: string | null;
  personIsAdult: boolean;
  followedAt: Date;
  notifyGroups: CreditGroup[] | null;
  kind: WorkEventKind;
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: CreditGroup[];
  jobs: string[];
  character: string | null;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  titleStatus: string | null;
  occurredAt: Date;
  media: EventFeedMedia | null;
}

export interface EventFeedPerson {
  tmdbId: number;
  name: string;
  profilePath: string | null;
  creditGroups: CreditGroup[];
  jobs: string[];
  character: string | null;
}

export interface EventFeedItem {
  kind: WorkEventKind;
  occurredAt: Date;
  mediaType: MediaType;
  titleTmdbId: number;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  titleStatus: string | null;
  media: EventFeedMedia | null;
  people: EventFeedPerson[];
}

export interface EventFeed {
  items: EventFeedItem[];
  total: number;
  hasMore: boolean;
}

export interface EventFeedQuery {
  since: Date | null;
  limit: number;
  offset: number;
}
