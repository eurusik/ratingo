import type { TitleIdentity } from '../entities/title-identity.entity';

export interface ITitleResyncPort {
  requestResync(title: TitleIdentity): Promise<void>;
}

export const TITLE_RESYNC_PORT = Symbol('TITLE_RESYNC_PORT');
