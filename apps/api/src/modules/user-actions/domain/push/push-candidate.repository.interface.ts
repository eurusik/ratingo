import type { SubscriptionTrigger } from '../entities/user-subscription.entity';

import type { PushRecipient } from './push-candidate.entity';

export const PUSH_CANDIDATE_REPOSITORY = Symbol('PUSH_CANDIDATE_REPOSITORY');

export interface IPushCandidateRepository {
  findRecipients(since: Date): Promise<PushRecipient[]>;
  claim(notificationIds: string[], now: Date): Promise<string[]>;
  skipTitle(
    userId: string,
    mediaItemId: string,
    triggers: SubscriptionTrigger[],
    now: Date,
  ): Promise<void>;
}
