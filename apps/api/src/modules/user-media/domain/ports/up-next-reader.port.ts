import { type UpNextCandidate } from '../entities/up-next.entity';

export const UP_NEXT_READER_PORT = Symbol('UP_NEXT_READER_PORT');

export interface IUpNextReaderPort {
  listCandidates(userId: string, now: Date): Promise<UpNextCandidate[]>;
}
