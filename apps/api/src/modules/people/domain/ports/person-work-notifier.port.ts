import { type PersonCreditKey } from '../utils/person-credit-key';

export interface IPersonWorkNotifierPort {
  requestNotification(title: PersonCreditKey): Promise<void>;
}

export const PERSON_WORK_NOTIFIER_PORT = Symbol('PERSON_WORK_NOTIFIER_PORT');
