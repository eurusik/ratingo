import { type MediaType } from '@/common/enums/media-type.enum';
import { type FullCredits } from '@/modules/shared/contracts';

export interface ITitleCreditsSourcePort {
  getFullCredits(tmdbId: number, type: MediaType): Promise<FullCredits | null>;
}

export const TITLE_CREDITS_SOURCE_PORT = Symbol('TITLE_CREDITS_SOURCE_PORT');
