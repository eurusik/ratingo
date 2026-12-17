export const PERSON_STUB_SHADOW_OUTCOME = {
  MATCH: 'match',
  MISSING: 'missing',
  NAME: 'name',
  PROFILE_PATH: 'profile_path',
  FAILED: 'failed',
} as const;

export type PersonStubShadowOutcome =
  (typeof PERSON_STUB_SHADOW_OUTCOME)[keyof typeof PERSON_STUB_SHADOW_OUTCOME];

export const PERSON_STUB_SHADOW_MAX_RUNNING = 4;

export const PERSON_STUB_CLEANUP_BATCH_SIZE = 1000;
