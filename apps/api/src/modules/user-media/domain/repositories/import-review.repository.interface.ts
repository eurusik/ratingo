import { type ImportPendingItem } from '../entities/import-pending-item';
import { type ImportReview } from '../entities/import-review';

export const IMPORT_REVIEW_REPOSITORY = Symbol('IMPORT_REVIEW_REPOSITORY');

export interface IImportReviewRepository {
  findForUser(userId: string, limit: number): Promise<ImportReview>;
  findOwnedItems(userId: string, itemIds: readonly string[]): Promise<ImportPendingItem[]>;
  markReviewedWithDuplicates(userId: string, itemId: string, reviewedAt: Date): Promise<string[]>;
  clearReviewed(itemIds: readonly string[]): Promise<void>;
}
