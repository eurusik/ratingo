import type { Season, TrackingState } from '@/entities/episode';
import type { MediaType } from '@/shared/api';

export type UpcomingKind = 'dated' | 'undated';

export interface ActionMedia {
  mediaItemId: string;
  type: MediaType;
  slug: string;
  title: string;
  showId?: string;
  seasons?: Season[];
  seasonCount?: number;
  episodeCount?: number;
  trackingState?: TrackingState;
  upcoming?: UpcomingKind;
}

export type PageMedia = Omit<ActionMedia, 'seasons'>;
