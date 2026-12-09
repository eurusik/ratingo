import { type Credits } from '@/modules/shared/contracts';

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
  findPage(query: TitleCreditsPageQuery): Promise<TitleCredits[]>;
}

export const TITLE_CREDITS_REPOSITORY = Symbol('TITLE_CREDITS_REPOSITORY');
