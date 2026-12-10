import { type KnownTitleMatch } from '../entities/known-people';

export interface IKnownPeopleRepository {
  isReadyTitle(mediaItemId: string): Promise<boolean>;
  findMatches(userId: string, mediaItemId: string): Promise<KnownTitleMatch[]>;
}

export const KNOWN_PEOPLE_REPOSITORY = Symbol('KNOWN_PEOPLE_REPOSITORY');
