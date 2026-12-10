import { type MediaType } from '@/common/enums/media-type.enum';
import { type FullCredits } from '@/modules/shared/contracts';

import { type TitleCreditsRecord } from '../types/title-credits.types';
import { type DatabaseTransaction } from '../types/transaction.type';

export interface IMediaCreditsRepository {
  replace(tx: DatabaseTransaction, mediaItemId: string, credits: FullCredits): Promise<void>;
  store(mediaItemId: string, credits: FullCredits): Promise<void>;
  findBySlug(type: MediaType, slug: string): Promise<TitleCreditsRecord | null>;
}

export const MEDIA_CREDITS_REPOSITORY = Symbol('MEDIA_CREDITS_REPOSITORY');
