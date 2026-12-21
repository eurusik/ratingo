import { type Credits } from '@/modules/shared/contracts';

import { type PersonStub } from '../entities/person';

export interface TitleCredits {
  mediaItemId: string;
  credits: Credits | null;
}

export interface TitleCreditsPageQuery {
  afterMediaItemId: string | null;
  limit: number;
}

export interface ITitleCreditsRepository {
  findByMediaItemId(mediaItemId: string): Promise<Credits | null>;
  findFullCreditPeople(mediaItemId: string): Promise<PersonStub[]>;
  findCreditedIdentity(personTmdbId: number): Promise<PersonStub | null>;
  findPage(query: TitleCreditsPageQuery): Promise<TitleCredits[]>;
}

export const TITLE_CREDITS_REPOSITORY = Symbol('TITLE_CREDITS_REPOSITORY');
