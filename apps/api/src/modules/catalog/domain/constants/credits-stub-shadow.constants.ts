import { CREDITED_PERSON_FIELD } from '../utils/credited-person.utils';

export const CREDITS_STUB_SHADOW_OUTCOME = {
  MATCH: 'match',
  ...CREDITED_PERSON_FIELD,
  FAILED: 'failed',
} as const;

export type CreditsStubShadowOutcome =
  (typeof CREDITS_STUB_SHADOW_OUTCOME)[keyof typeof CREDITS_STUB_SHADOW_OUTCOME];

export const CREDITS_STUB_SHADOW_MAX_RUNNING = 4;
