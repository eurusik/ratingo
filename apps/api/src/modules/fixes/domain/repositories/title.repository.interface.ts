import type { TitleIdentity } from '../entities/title-identity.entity';

export interface ITitleRepository {
  findReady(mediaItemId: string): Promise<TitleIdentity | null>;
}

export const TITLE_REPOSITORY = Symbol('TITLE_REPOSITORY');
