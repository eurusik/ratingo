import { type PersonWorkTitle } from '../entities/user-notification.entity';

export const NOTIFIABLE_TITLE_PORT = Symbol('NOTIFIABLE_TITLE_PORT');

export interface INotifiableTitlePort {
  findNotifiableMediaItemId(title: PersonWorkTitle): Promise<string | null>;
}
