import { type CreditGroup } from '../constants/credit-group';

export interface PersonFollow {
  userId: string;
  personId: string;
  notifyGroups: CreditGroup[] | null;
  createdAt: Date;
}
