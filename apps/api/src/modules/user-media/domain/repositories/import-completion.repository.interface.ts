import { type ImportLeftovers } from '../entities/import-leftovers';

export const IMPORT_COMPLETION_REPOSITORY = Symbol('IMPORT_COMPLETION_REPOSITORY');

export interface ClaimFinishedBatchesInput {
  userId: string;
  activeSince: Date;
  claimedAt: Date;
  finishedBefore?: Date;
}

export interface IImportCompletionRepository {
  claimFinishedBatches(input: ClaimFinishedBatchesInput): Promise<string[]>;
  releaseClaim(batchIds: readonly string[]): Promise<void>;
  findLeftovers(batchIds: readonly string[]): Promise<ImportLeftovers | null>;
  findUsersWithFinishedBatches(
    activeSince: Date,
    finishedBefore: Date,
    limit: number,
  ): Promise<string[]>;
}
