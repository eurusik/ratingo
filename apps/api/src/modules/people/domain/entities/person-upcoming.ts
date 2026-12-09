import { type MediaType } from '@/common/enums/media-type.enum';

import { type CreditGroup } from '../constants/credit-group';

export interface UpcomingCreditCandidate {
  personTmdbId: number;
  personName: string;
  personProfilePath: string | null;
  notifyGroups: CreditGroup[] | null;
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: CreditGroup[];
  character: string | null;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  popularity: number | null;
  catalogSlug: string | null;
}

export interface UpcomingTitlePerson {
  tmdbId: number;
  name: string;
  profilePath: string | null;
  creditGroups: CreditGroup[];
  character: string | null;
}

export interface UpcomingTitle {
  mediaType: MediaType;
  titleTmdbId: number;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  catalogSlug: string | null;
  people: UpcomingTitlePerson[];
}
