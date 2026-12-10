import type { MediaType } from '@/shared/api';
import { mediaCastRoute, mediaCrewRoute } from '@/shared/config';

export type CreditsView = 'cast' | 'crew';

const VIEW_ROUTE = { cast: mediaCastRoute, crew: mediaCrewRoute } as const;

export function creditsViewRoute(view: CreditsView, type: MediaType, slug: string): string {
  return VIEW_ROUTE[view](type, slug);
}
