import type { components } from '@ratingo/api-contract';
import { apiGet, apiPost } from '@ratingo/web-core/api';

type ImportMediaRequest = components['schemas']['ImportMediaDto'];
type CancelImportResponse = components['schemas']['CancelImportBatchesResponseDto'];
export type MediaImportResult = components['schemas']['CsvImportResultDto'];
export type ImportBatch = components['schemas']['ImportBatchStatusDto'];
export type ImportReview = components['schemas']['ImportReviewDto'];
export type ImportReviewMissingTitle = components['schemas']['ImportReviewMissingTitleDto'];
export type ImportReviewShow = components['schemas']['ImportReviewShowDto'];
export type ImportReviewSummary = components['schemas']['ImportReviewSummaryDto'];
export type ImportTitleCandidate = components['schemas']['ImportTitleCandidateDto'];
export type ShowsWatched = components['schemas']['ShowsWatchedDto'];
type MatchImportItem = components['schemas']['MatchImportItemDto'];

const REVIEW_PATH = 'user-media/import/review';

export const mediaImportApi = {
  importMedia(request: ImportMediaRequest): Promise<MediaImportResult> {
    return apiPost<MediaImportResult>('user-media/import', request);
  },

  getBatches(): Promise<ImportBatch[]> {
    return apiGet<ImportBatch[]>('user-media/import/status');
  },

  cancelBatches(batchIds: readonly string[]): Promise<CancelImportResponse> {
    return apiPost<CancelImportResponse>('user-media/import/cancel', { batchIds });
  },

  getReview(): Promise<ImportReview> {
    return apiGet<ImportReview>(REVIEW_PATH);
  },

  getCandidates(itemId: string, query: string | undefined, signal?: AbortSignal) {
    return apiGet<ImportTitleCandidate[]>(`${REVIEW_PATH}/${itemId}/candidates`, {
      searchParams: query ? { query } : undefined,
      signal,
    });
  },

  matchItem(itemId: string, media: MatchImportItem): Promise<void> {
    return apiPost<void>(`${REVIEW_PATH}/${itemId}/match`, media);
  },

  dismissItem(itemId: string): Promise<void> {
    return apiPost<void>(`${REVIEW_PATH}/${itemId}/dismiss`, {});
  },

  getReviewSummary(): Promise<ImportReviewSummary> {
    return apiGet<ImportReviewSummary>(`${REVIEW_PATH}/summary`);
  },

  dismissReviewHint(): Promise<void> {
    return apiPost<void>(`${REVIEW_PATH}/hint/dismiss`, {});
  },

  markShowsWatched(itemIds: readonly string[]): Promise<ShowsWatched> {
    return apiPost<ShowsWatched>(`${REVIEW_PATH}/shows/watched`, { itemIds });
  },
} as const;
