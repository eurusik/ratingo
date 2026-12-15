import { type ImportLeftovers } from '../entities/import-leftovers';

export const IMPORT_COMPLETION_REPOSITORY = Symbol('IMPORT_COMPLETION_REPOSITORY');

export interface IImportCompletionRepository {
  claimFinishedBatches(userId: string, activeSince: Date, claimedAt: Date): Promise<string[]>;
  releaseClaim(batchIds: readonly string[]): Promise<void>;
  findLeftovers(batchIds: readonly string[]): Promise<ImportLeftovers | null>;
  findUsersWithFinishedBatches(
    activeSince: Date,
    finishedBefore: Date,
    limit: number,
  ): Promise<string[]>;
}
