import { type CreditGroup } from '../constants/credit-group';

export interface PersonFollowSettings {
  tmdbId: number;
  notifyGroups: CreditGroup[] | null;
  followedAt: Date;
}

export interface PersonFollow {
  userId: string;
  personId: string;
  notifyGroups: CreditGroup[] | null;
  createdAt: Date;
}
