import type { TitleRefreshStatusType } from '../constants/title-refresh.constants';
import type { TitleIdentity } from '../entities/title-identity.entity';

export interface ITitleRefreshPort {
  start(title: TitleIdentity): Promise<string>;
  findStatus(refreshId: string): Promise<TitleRefreshStatusType | null>;
}

export const TITLE_REFRESH_PORT = Symbol('TITLE_REFRESH_PORT');
