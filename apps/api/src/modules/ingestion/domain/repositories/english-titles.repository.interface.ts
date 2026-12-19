import { type MediaType } from '@/common/enums/media-type.enum';

import { type BackfillPage } from './backfill-page.interface';

export interface EnglishTitleCandidate {
  mediaItemId: string;
  tmdbId: number;
  type: MediaType;
}

export interface IEnglishTitlesRepository {
  findCandidates(page: BackfillPage): Promise<EnglishTitleCandidate[]>;
  hasEnglishTitle(type: MediaType, tmdbId: number): Promise<boolean>;
  saveEnglishTitle(
    mediaItemId: string,
    englishTitle: string | null,
    checkedAt: Date,
  ): Promise<void>;
}

export const ENGLISH_TITLES_REPOSITORY = Symbol('ENGLISH_TITLES_REPOSITORY');
