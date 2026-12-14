import { type TitleMatch, type TitleSearchQuery } from '@/modules/shared/title-search/domain';

export interface TitleMatchCandidate {
  key: string;
  title: string;
  originalTitle: string | null;
  releaseYear: number | null;
}

export interface ITitleMatchPort {
  classify(
    query: TitleSearchQuery,
    candidates: TitleMatchCandidate[],
  ): Promise<Map<string, TitleMatch>>;
}

export const TITLE_MATCH_PORT = Symbol('TITLE_MATCH_PORT');
