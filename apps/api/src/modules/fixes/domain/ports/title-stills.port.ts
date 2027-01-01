import type { TitleStill } from '@/modules/shared/contracts';

import type { TitleIdentity } from '../entities/title-identity.entity';

export interface ITitleStillsPort {
  listStills(title: TitleIdentity): Promise<TitleStill[]>;
}

export const TITLE_STILLS_PORT = Symbol('TITLE_STILLS_PORT');
