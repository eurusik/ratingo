import { registerAs } from '@nestjs/config';

import {
  DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE,
  PEOPLE_DOCS_READ_MODE,
  PEOPLE_DOCS_READ_MODE_VALUES,
  type PeopleDocsReadMode,
} from '@/modules/people/domain/constants/person-document.constants';

export const PEOPLE_DOCS_READ_ENV = 'PEOPLE_DOCS_READ';
export const PEOPLE_DOCS_SHADOW_SAMPLE_ENV = 'PEOPLE_DOCS_SHADOW_SAMPLE';
export const PEOPLE_UNFOLLOWED_ROWS_CLEANUP_ENV = 'PEOPLE_UNFOLLOWED_ROWS_CLEANUP';

export interface PeopleDocsConfig {
  readMode: PeopleDocsReadMode;
  shadowSample: number;
  unfollowedRowsCleanup: boolean;
}

export function resolvePeopleDocsReadMode(raw: string | undefined): PeopleDocsReadMode {
  const mode = raw?.trim().toLowerCase() ?? '';
  return PEOPLE_DOCS_READ_MODE_VALUES.includes(mode)
    ? (mode as PeopleDocsReadMode)
    : PEOPLE_DOCS_READ_MODE.OFF;
}

export function resolvePeopleDocsShadowSample(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE;
  }
  const sample = Number(raw);
  return Number.isFinite(sample) && sample >= 0 && sample <= 1
    ? sample
    : DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE;
}

export function resolvePeopleDocsConfig(env: NodeJS.ProcessEnv): PeopleDocsConfig {
  return {
    readMode: resolvePeopleDocsReadMode(env[PEOPLE_DOCS_READ_ENV]),
    shadowSample: resolvePeopleDocsShadowSample(env[PEOPLE_DOCS_SHADOW_SAMPLE_ENV]),
    unfollowedRowsCleanup: env[PEOPLE_UNFOLLOWED_ROWS_CLEANUP_ENV]?.trim() === 'true',
  };
}

export default registerAs('peopleDocs', (): PeopleDocsConfig =>
  resolvePeopleDocsConfig(process.env),
);
