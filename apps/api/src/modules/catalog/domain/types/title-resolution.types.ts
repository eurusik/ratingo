import { type IngestionStatus } from '@/common/enums/ingestion-status.enum';

export const TITLE_RESOLUTION_STATUS = {
  READY: 'ready',
  PENDING: 'pending',
} as const;

export type TitleResolutionStatus =
  (typeof TITLE_RESOLUTION_STATUS)[keyof typeof TITLE_RESOLUTION_STATUS];

export const TITLE_RESOLUTION_STATUS_VALUES: TitleResolutionStatus[] =
  Object.values(TITLE_RESOLUTION_STATUS);

export type TitleResolution =
  | { status: typeof TITLE_RESOLUTION_STATUS.READY; slug: string }
  | {
      status: typeof TITLE_RESOLUTION_STATUS.PENDING;
      slug: string;
      tmdbId: number;
      title: string;
    };

export interface TitleSlugMatch {
  slug: string;
  tmdbId: number;
  title: string;
  ingestionStatus: IngestionStatus;
}
