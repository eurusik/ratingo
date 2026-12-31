import { type MediaType } from '@/common/enums/media-type.enum';

import { type EnglishTitleCheck } from '../english-title-check';

import { type BackfillPage } from './backfill-page.interface';

export interface EnglishTitleCandidate {
  mediaItemId: string;
  tmdbId: number;
  type: MediaType;
}

export interface StoredEnglishTitle extends EnglishTitleCheck {
  mediaItemId: string;
  englishTitle: string | null;
}

export interface IEnglishTitlesRepository {
  findCandidates(page: BackfillPage): Promise<EnglishTitleCandidate[]>;
  findStoredEnglishTitle(type: MediaType, tmdbId: number): Promise<StoredEnglishTitle | null>;
  saveEnglishTitle(
    title: EnglishTitleCandidate,
    englishTitle: string | null,
    checkedAt: Date,
  ): Promise<void>;
}

export const ENGLISH_TITLES_REPOSITORY = Symbol('ENGLISH_TITLES_REPOSITORY');
