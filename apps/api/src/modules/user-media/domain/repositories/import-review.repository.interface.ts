import { type ImportReview } from '../entities/import-review';

export const IMPORT_REVIEW_REPOSITORY = Symbol('IMPORT_REVIEW_REPOSITORY');

export interface IImportReviewRepository {
  findForUser(userId: string, limit: number): Promise<ImportReview>;
  markReviewedWithDuplicates(userId: string, itemId: string, reviewedAt: Date): Promise<number>;
  reopenFailedItem(itemId: string): Promise<boolean>;
}
