import { type MediaType } from '@/common/enums/media-type.enum';

import { type CreditGroup } from '../constants/credit-group';

export interface PersonCredit {
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: CreditGroup[];
  jobs: string[];
  character: string | null;
  title: string;
  originalTitle: string | null;
  posterPath: string | null;
  releaseDate: string | null;
  episodeCount: number | null;
  billingOrder: number | null;
  genreIds: number[];
  voteCount: number | null;
  voteAverage: number | null;
  popularity: number | null;
  knownForRank: number | null;
  isBaseline: boolean;
}
