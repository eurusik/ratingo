import { registerAs } from '@nestjs/config';

const PEOPLE_STUBS_SHADOW_SAMPLE_ENV = 'PEOPLE_STUBS_SHADOW_SAMPLE';
const PEOPLE_STUB_CLEANUP_ENV = 'PEOPLE_STUB_CLEANUP';
const PEOPLE_STUB_BACKFILL_ON_START_ENV = 'PEOPLE_STUB_BACKFILL_ON_START';

export interface PeopleStubsConfig {
  shadowSample: number;
  cleanup: boolean;
  backfillOnStart: boolean;
}

function resolveShadowSample(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    return 0;
  }
  const sample = Number(raw);
  return Number.isFinite(sample) && sample >= 0 && sample <= 1 ? sample : 0;
}

function isEnabled(raw: string | undefined): boolean {
  return raw?.trim().toLowerCase() === 'true';
}

export function resolvePeopleStubsConfig(env: NodeJS.ProcessEnv): PeopleStubsConfig {
  return {
    shadowSample: resolveShadowSample(env[PEOPLE_STUBS_SHADOW_SAMPLE_ENV]),
    cleanup: isEnabled(env[PEOPLE_STUB_CLEANUP_ENV]),
    backfillOnStart: isEnabled(env[PEOPLE_STUB_BACKFILL_ON_START_ENV]),
  };
}

export default registerAs('peopleStubs', (): PeopleStubsConfig =>
  resolvePeopleStubsConfig(process.env),
);
