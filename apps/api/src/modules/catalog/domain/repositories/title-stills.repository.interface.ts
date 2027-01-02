import { type MediaType } from '@/common/enums/media-type.enum';
import { type CheckedStill, type TitleStill } from '@/modules/shared/contracts';

import { type StillsOwner } from '../types/title-stills.types';

export interface StoredTitleStills extends StillsOwner {
  hiddenStills: string[] | null;
  backdropPath: string | null;
  mobileBackdropPath: string | null;
  stillsCheckedAt: Date | null;
}

export interface ITitleStillsRepository {
  save(title: StillsOwner, stills: readonly CheckedStill[], checkedAt: Date): Promise<void>;
  findChecked(title: StillsOwner): Promise<CheckedStill[] | null>;
  findVisible(title: StoredTitleStills): Promise<TitleStill[]>;
  findVisibleBySlug(type: MediaType, slug: string): Promise<TitleStill[] | null>;
  findTitlesToCheck(checkedBefore: Date, limit: number): Promise<StillsOwner[]>;
}

export type ITitleStillsStore = Pick<
  ITitleStillsRepository,
  'save' | 'findChecked' | 'findTitlesToCheck'
>;

export const TITLE_STILLS_REPOSITORY = Symbol('TITLE_STILLS_REPOSITORY');
